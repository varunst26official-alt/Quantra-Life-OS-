/**
 * Quantra On-Device PDF Text Extractor
 * Extracts coordinate-ordered plain text from client-side PDF files with zero server transmission.
 * Always clones the ArrayBuffer before passing to PDF.js so password retries never fail with
 * "Cannot perform Construct on a detached ArrayBuffer".
 */
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf';

// Configure PDF.js worker: local same-origin asset
if (typeof window !== 'undefined' && (pdfjsLib as any).GlobalWorkerOptions) {
  (pdfjsLib as any).GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
}

export interface PdfExtractionOptions {
  password?: string;
  onPasswordNeeded?: () => Promise<string | null>;
}

interface PdfTextItem {
  str?: string;
  transform?: number[];
  width?: number;
}

/**
 * Reconstructs reading-order lines from PDF.js text items using (x, y) coordinates.
 * Preserves table rows on bank statements while keeping multi-line GPay/UPI cards clean.
 */
function reconstructLinesFromPdfItems(items: PdfTextItem[]): string[] {
  const positioned = items
    .filter((it) => typeof it.str === 'string' && it.str.trim().length > 0)
    .map((it) => ({
      str: (it.str || '').trim(),
      x: Array.isArray(it.transform) ? Number(it.transform[4] || 0) : 0,
      y: Array.isArray(it.transform) ? Number(it.transform[5] || 0) : 0,
      w: typeof it.width === 'number' ? it.width : 0,
    }));

  if (positioned.length === 0) return [];

  // Sort top-to-bottom (y descending), then left-to-right (x ascending)
  positioned.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 2.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; items: typeof positioned }> = [];
  for (const item of positioned) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - item.y) <= 2.5) {
      lastRow.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x);
    let line = '';
    let prevEnd = -1;
    for (const cell of row.items) {
      if (!line) {
        line = cell.str;
      } else {
        const gap = cell.x - prevEnd;
        // Large horizontal gap indicates a separate table column
        line += gap > 18 ? ' | ' : ' ';
        line += cell.str;
      }
      prevEnd = cell.x + cell.w;
    }
    return line.trim();
  });
}

export async function extractTextFromPdfArrayBuffer(
  buffer: ArrayBuffer,
  passwordOrOptions?: string | PdfExtractionOptions
): Promise<string> {
  if (!buffer || buffer.byteLength === 0) {
    throw new Error('Empty or unreadable PDF buffer. Please re-select the PDF file.');
  }

  const initialPassword =
    typeof passwordOrOptions === 'string' ? passwordOrOptions : passwordOrOptions?.password;
  const onPasswordNeeded =
    typeof passwordOrOptions === 'object' ? passwordOrOptions.onPasswordNeeded : undefined;

  const getCandidatePasswords = (pwd?: string): string[] => {
    if (!pwd || !pwd.trim()) return [''];
    const trimmed = pwd.trim();
    return Array.from(new Set([trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()]));
  };

  // Clone buffer once at entry so we never mutate/detach caller's ArrayBuffer
  const safeMasterCopy = buffer.slice(0);
  const candidates = getCandidatePasswords(initialPassword);
  let lastError: any = null;

  for (const candidatePwd of candidates) {
    try {
      // Clone per attempt because PDF.js worker transfers/detaches the underlying ArrayBuffer
      const attemptBytes = new Uint8Array(safeMasterCopy.slice(0));
      const docInit: any = {
        data: attemptBytes,
        isEvalSupported: false,
        useWorkerFetch: false,
        disableFontFace: true,
      };
      if (candidatePwd) {
        docInit.password = candidatePwd;
      }

      const loadingTask = pdfjsLib.getDocument(docInit);

      loadingTask.onPassword = (callback: (p: string) => void, _reason: number) => {
        callback(candidatePwd || '');
      };

      const pdfDoc = await loadingTask.promise;
      const pagesText: string[] = [];

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        const page = await pdfDoc.getPage(pageNum);
        const content = await page.getTextContent();
        const lines = reconstructLinesFromPdfItems(content.items as PdfTextItem[]);
        pagesText.push(lines.join('\n'));
      }

      return pagesText.join('\n---PAGE---\n');
    } catch (err: any) {
      lastError = err;
      const isPasswordError =
        err?.name === 'PasswordException' ||
        err?.code === 1 ||
        err?.code === 2 ||
        (err?.message && /password/i.test(err.message));

      if (!isPasswordError) {
        throw err;
      }
    }
  }

  if (
    onPasswordNeeded &&
    (lastError?.name === 'PasswordException' || /password/i.test(lastError?.message || ''))
  ) {
    const promptedPwd = await onPasswordNeeded();
    if (promptedPwd) {
      return extractTextFromPdfArrayBuffer(safeMasterCopy, promptedPwd);
    }
  }

  throw lastError;
}

/**
 * Fallback for scanned/image-only PDFs that contain no embedded text layer.
 * Renders up to `maxPages` pages to an offscreen canvas and runs 100% offline Tesseract OCR.
 */
export async function extractTextFromScannedPdfWithOcr(
  buffer: ArrayBuffer,
  password?: string,
  onProgress?: (page: number, total: number) => void,
  maxPages = 10
): Promise<string> {
  if (!buffer || buffer.byteLength === 0 || typeof document === 'undefined') {
    return '';
  }

  const attemptBytes = new Uint8Array(buffer.slice(0));
  const docInit: any = {
    data: attemptBytes,
    isEvalSupported: false,
    useWorkerFetch: false,
    disableFontFace: true,
  };
  if (password && password.trim()) {
    docInit.password = password.trim();
  }

  const pdfDoc = await pdfjsLib.getDocument(docInit).promise;
  const pagesToScan = Math.min(pdfDoc.numPages, maxPages);

  const { createWorker } = await import('tesseract.js');
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const worker = await createWorker('eng', 1, {
    workerPath: origin ? `${origin}/tesseract/worker.min.js` : '/tesseract/worker.min.js',
    corePath: origin
      ? `${origin}/tesseract/tesseract-core-simd-lstm.wasm.js`
      : '/tesseract/tesseract-core-simd-lstm.wasm.js',
    langPath: origin ? `${origin}/tesseract` : '/tesseract',
  });

  const pagesText: string[] = [];
  try {
    for (let pageNum = 1; pageNum <= pagesToScan; pageNum++) {
      onProgress?.(pageNum, pagesToScan);
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      await page.render({ canvasContext: ctx, viewport }).promise;
      const result = await worker.recognize(canvas);
      const text = result?.data?.text || '';
      if (text.trim()) {
        pagesText.push(text);
      }
    }
  } finally {
    await worker.terminate();
  }

  return pagesText.join('\n---PAGE---\n');
}
