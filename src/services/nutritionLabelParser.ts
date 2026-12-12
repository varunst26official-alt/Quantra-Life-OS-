import { calculateFromPer100g, NutrientMacros } from './nutritionService';

export interface NutritionLabelAnalysis {
  productName: string | null;
  servingSizeGrams: number | null;
  servingsPerPack: number | null;
  per100g: NutrientMacros;
  perServing: NutrientMacros;
  hasPer100g: boolean;
  hasPerServing: boolean;
  energyEstimatedFromMacros: boolean;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  rawText: string;
  notes: string[];
}

interface ExtractedRow {
  per100g: number | null;
  perServing: number | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Normalizes common Tesseract OCR artifacts on Indian & packaged nutrition labels.
 * Example: "11.259" -> "11.25g" (trailing 9 misread for 'g'), "kca1" -> "kcal".
 */
function normalizeOcrText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/[|¦]/g, ' ')
    .replace(/kca[l1!]/gi, 'kcal')
    .replace(/(\d+\.\d{1,2})9\b/g, '$1g')
    .replace(/(\d+)\s*gms?\b/gi, '$1g');
}

/**
 * Extracts numeric values from a single OCR line, ignoring percentage RDA values (e.g. "13.1%").
 * Also recovers common OCR "g" -> "9" on integer gram values like "459" -> "45g" when appropriate.
 */
function extractLineNumbers(line: string, isEnergyRow = false): number[] {
  // Remove percentage tokens like "6.9%", "13.1 %", "0%"
  const withoutPercent = line.replace(/\d+(?:\.\d+)?\s*%/g, ' ');
  const tokens: number[] = [];

  const regex = /(\d+(?:\.\d+)?)\s*(kcal|mg|mcg|ug|g|ml)?/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutPercent)) !== null) {
    const rawNum = match[1];
    const unit = (match[2] || '').toLowerCase();
    let val = parseFloat(rawNum);
    if (!Number.isFinite(val)) continue;

    // Fix OCR trailing '9' misread for 'g' on integer macro values (e.g. "459" -> 45, "359" -> 35)
    // Only apply for non-energy, non-mg rows where integer ends in 9, has no unit, and val > 100
    if (!isEnergyRow && !unit && !rawNum.includes('.') && rawNum.length >= 3 && rawNum.endsWith('9') && val > 100) {
      const stripped = parseFloat(rawNum.slice(0, -1));
      if (stripped > 0 && stripped <= 100) {
        val = stripped;
      }
    }

    tokens.push(val);
  }

  return tokens;
}

function matchNutrientRow(
  lines: string[],
  pattern: RegExp,
  options: {
    isEnergy?: boolean;
    hasBothColumns: boolean;
    servingSizeGrams: number | null;
    preferServingOnly: boolean;
    maxPlausiblePer100g?: number;
  }
): ExtractedRow {
  for (const line of lines) {
    if (!pattern.test(line)) continue;
    const nums = extractLineNumbers(line, options.isEnergy).filter((n) =>
      options.maxPlausiblePer100g ? n <= options.maxPlausiblePer100g : true
    );
    if (nums.length === 0) continue;

    if (nums.length >= 2) {
      const first = nums[0];
      const second = nums[1];
      if (options.servingSizeGrams && options.servingSizeGrams < 100 && second <= first) {
        return { per100g: first, perServing: second };
      }
      if (options.servingSizeGrams && options.servingSizeGrams > 100 && second >= first) {
        return { per100g: first, perServing: second };
      }
      return { per100g: first, perServing: second };
    }

    // Only 1 number found on this line
    if (options.preferServingOnly && !options.hasBothColumns) {
      return { per100g: null, perServing: nums[0] };
    }
    return { per100g: nums[0], perServing: null };
  }

  return { per100g: null, perServing: null };
}

/**
 * Deterministic nutrition label parser.
 * Extracts Serving Size, Servings per pack, Per 100g, and Per Serving nutrition values,
 * and cross-calculates missing Per Serving or Per 100g columns deterministically.
 */
export function parseNutritionLabelText(rawText: string): NutritionLabelAnalysis {
  const normalized = normalizeOcrText(rawText);
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const notes: string[] = [];

  // 1. Detect Serving Size (grams / ml)
  let servingSizeGrams: number | null = null;
  const servingMatch = normalized.match(
    /serving\s*size\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(g|ml)\b/i
  );
  if (servingMatch) {
    servingSizeGrams = parseFloat(servingMatch[1]);
  } else {
    // Handle OCR trailing '9' on Serving size (e.g. "Serving size 259")
    const servingFallback = normalized.match(/serving\s*size\s*[:\-]?\s*(\d+)9\b/i);
    if (servingFallback) {
      servingSizeGrams = parseFloat(servingFallback[1]);
      notes.push(`Interpreted serving size "${servingFallback[1]}9" as ${servingSizeGrams}g.`);
    }
  }

  // 2. Detect Servings per pack
  let servingsPerPack: number | null = null;
  const packMatch =
    normalized.match(/(\d+(?:\.\d+)?)\s*servings?\s*per\s*(?:pack|container|bag|box)/i) ||
    normalized.match(/servings?\s*per\s*(?:pack|container|bag|box)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i);
  if (packMatch) {
    servingsPerPack = parseFloat(packMatch[1]);
  }

  // 3. Detect Net Weight / Quantity if servingSizeGrams missing
  let netWeightGrams: number | null = null;
  const netMatch = normalized.match(/(?:net\s*(?:quantity|wt|weight)|quantity)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
  if (netMatch) {
    netWeightGrams = parseFloat(netMatch[1]);
  }
  if (!servingSizeGrams && netWeightGrams && servingsPerPack && servingsPerPack > 0) {
    servingSizeGrams = round2(netWeightGrams / servingsPerPack);
    notes.push(`Derived serving size (${servingSizeGrams}g) from ${netWeightGrams}g / ${servingsPerPack} servings.`);
  }

  // 4. Detect column headers
  const hasPer100Header = /per\s*100\s*(?:g|ml)/i.test(normalized);
  const hasPerServingHeader = /per\s*serving/i.test(normalized);
  const hasBothColumns = hasPer100Header && hasPerServingHeader;
  const preferServingOnly = hasPerServingHeader && !hasPer100Header;

  // 5. Extract nutrient rows
  const energy = matchNutrientRow(lines, /\b(?:energy|calories|calorific\s*value)\b/i, {
    isEnergy: true,
    hasBothColumns,
    servingSizeGrams,
    preferServingOnly,
    maxPlausiblePer100g: 950,
  });

  const protein = matchNutrientRow(lines, /\b(?:prot[ei]{1,2}n|proten)\b/i, {
    hasBothColumns,
    servingSizeGrams,
    preferServingOnly,
    maxPlausiblePer100g: 100,
  });

  const carbs = matchNutrientRow(
    lines,
    /\b(?:carb[oa]?hydrat[ec]?s?|cabohycrate|carbohycr|total\s*carbs?)\b/i,
    {
      hasBothColumns,
      servingSizeGrams,
      preferServingOnly,
      maxPlausiblePer100g: 100,
    }
  );

  const sugars = matchNutrientRow(lines, /\b(?:total\s*sugars?|sugars?)\b/i, {
    hasBothColumns,
    servingSizeGrams,
    preferServingOnly,
    maxPlausiblePer100g: 100,
  });

  const fat = matchNutrientRow(lines, /\b(?:total\s*fat|fowift|(?<!saturated\s)(?<!trans\s)fat)\b/i, {
    hasBothColumns,
    servingSizeGrams,
    preferServingOnly,
    maxPlausiblePer100g: 100,
  });

  const saturatedFat = matchNutrientRow(
    lines,
    /\b(?:saturated\s*fat|sat\.?\s*fat|armedfat|strated\s*fat)\b/i,
    {
      hasBothColumns,
      servingSizeGrams,
      preferServingOnly,
      maxPlausiblePer100g: 100,
    }
  );

  const fiber = matchNutrientRow(lines, /\b(?:dietary\s*fib[er]{2}|fib[er]{2})\b/i, {
    hasBothColumns,
    servingSizeGrams,
    preferServingOnly,
    maxPlausiblePer100g: 100,
  });

  const sodium = matchNutrientRow(lines, /\b(?:sodium)\b/i, {
    hasBothColumns,
    servingSizeGrams,
    preferServingOnly,
    maxPlausiblePer100g: 10000,
  });

  let per100g: NutrientMacros = {
    calories: round2(energy.per100g ?? 0),
    proteinGrams: round2(protein.per100g ?? 0),
    carbsGrams: round2(carbs.per100g ?? 0),
    fatGrams: round2(fat.per100g ?? 0),
    fiberGrams: round2(fiber.per100g ?? 0),
    sugarsGrams: round2(sugars.per100g ?? 0),
    saturatedFatGrams: round2(saturatedFat.per100g ?? 0),
    saltGrams: sodium.per100g ? round2((sodium.per100g * 2.5) / 1000) : 0,
  };

  let perServing: NutrientMacros = {
    calories: round2(energy.perServing ?? 0),
    proteinGrams: round2(protein.perServing ?? 0),
    carbsGrams: round2(carbs.perServing ?? 0),
    fatGrams: round2(fat.perServing ?? 0),
    fiberGrams: round2(fiber.perServing ?? 0),
    sugarsGrams: round2(sugars.perServing ?? 0),
    saturatedFatGrams: round2(saturatedFat.perServing ?? 0),
    saltGrams: sodium.perServing ? round2((sodium.perServing * 2.5) / 1000) : 0,
  };

  const hasAnyPer100g =
    per100g.calories > 0 ||
    per100g.proteinGrams > 0 ||
    per100g.carbsGrams > 0 ||
    per100g.fatGrams > 0;
  const hasAnyPerServing =
    perServing.calories > 0 ||
    perServing.proteinGrams > 0 ||
    perServing.carbsGrams > 0 ||
    perServing.fatGrams > 0;

  // 6. Deterministic Energy fallback from macros (P*4 + C*4 + F*9) if Energy line was unreadable
  let energyEstimatedFromMacros = false;
  if (per100g.calories === 0 && (per100g.proteinGrams > 0 || per100g.carbsGrams > 0 || per100g.fatGrams > 0)) {
    per100g.calories = Math.round(
      per100g.proteinGrams * 4 + per100g.carbsGrams * 4 + per100g.fatGrams * 9
    );
    energyEstimatedFromMacros = true;
    notes.push('Energy per 100g calculated deterministically from Protein, Carbs, and Fat (4/4/9 kcal/g).');
  }

  if (
    perServing.calories === 0 &&
    (perServing.proteinGrams > 0 || perServing.carbsGrams > 0 || perServing.fatGrams > 0)
  ) {
    if (per100g.calories > 0 && servingSizeGrams && servingSizeGrams > 0) {
      perServing.calories = Math.round((per100g.calories * servingSizeGrams) / 100);
    } else {
      perServing.calories = Math.round(
        perServing.proteinGrams * 4 + perServing.carbsGrams * 4 + perServing.fatGrams * 9
      );
      energyEstimatedFromMacros = true;
    }
  }

  // 7. Cross-calculate missing Per Serving from Per 100g * (servingSizeGrams / 100)
  const effectiveServing = servingSizeGrams && servingSizeGrams > 0 ? servingSizeGrams : 100;
  if (hasAnyPer100g && servingSizeGrams && servingSizeGrams > 0) {
    const computed = calculateFromPer100g(per100g, servingSizeGrams);
    perServing = {
      calories: perServing.calories > 0 ? perServing.calories : computed.calories,
      proteinGrams: perServing.proteinGrams > 0 ? perServing.proteinGrams : computed.proteinGrams,
      carbsGrams: perServing.carbsGrams > 0 ? perServing.carbsGrams : computed.carbsGrams,
      fatGrams: perServing.fatGrams > 0 ? perServing.fatGrams : computed.fatGrams,
      fiberGrams: (perServing.fiberGrams ?? 0) > 0 ? perServing.fiberGrams : computed.fiberGrams,
      sugarsGrams: (perServing.sugarsGrams ?? 0) > 0 ? perServing.sugarsGrams : computed.sugarsGrams,
      saturatedFatGrams:
        (perServing.saturatedFatGrams ?? 0) > 0
          ? perServing.saturatedFatGrams
          : computed.saturatedFatGrams,
      saltGrams: (perServing.saltGrams ?? 0) > 0 ? perServing.saltGrams : computed.saltGrams,
    };
  } else if (!hasAnyPer100g && hasAnyPerServing && effectiveServing > 0) {
    per100g = calculateFromPer100g(perServing, (100 * 100) / effectiveServing);
  }

  // 8. Confidence heuristic
  const macroHits =
    (per100g.proteinGrams > 0 || perServing.proteinGrams > 0 ? 1 : 0) +
    (per100g.carbsGrams > 0 || perServing.carbsGrams > 0 ? 1 : 0) +
    (per100g.fatGrams > 0 || perServing.fatGrams > 0 ? 1 : 0);

  let confidence: 'HIGH' | 'MEDIUM' | 'LOW' = 'LOW';
  if (macroHits === 3 && (per100g.calories > 0 || perServing.calories > 0)) {
    confidence = 'HIGH';
  } else if (macroHits >= 2 || per100g.calories > 0 || perServing.calories > 0) {
    confidence = 'MEDIUM';
  }

  // 9. Try to extract a product name from lines before "Nutritional Information"
  let productName: string | null = null;
  const infoIdx = lines.findIndex((l) => /nutritional?\s*(?:information|facts)/i.test(l));
  const headerLines = infoIdx > 0 ? lines.slice(0, infoIdx) : lines.slice(0, 3);
  const candidate = headerLines.find(
    (l) => l.length >= 4 && l.length <= 48 && /[A-Za-z]{3,}/.test(l) && !/nutritional/i.test(l)
  );
  if (candidate) {
    productName = candidate.replace(/[^A-Za-z0-9\s\-&']/g, '').trim() || null;
  }

  return {
    productName,
    servingSizeGrams,
    servingsPerPack,
    per100g,
    perServing,
    hasPer100g: hasAnyPer100g,
    hasPerServing: hasAnyPerServing || (hasAnyPer100g && Boolean(servingSizeGrams)),
    energyEstimatedFromMacros,
    confidence,
    rawText: normalized,
    notes,
  };
}

/**
 * Preprocesses a label image on an offscreen HTML5 Canvas:
 * 2x upscale + grayscale + contrast stretch so curved/glossy packets read more accurately.
 */
async function preprocessLabelImageForOcr(imageSrc: string): Promise<string> {
  if (typeof document === 'undefined') return imageSrc;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const scale = img.width < 1200 ? 2 : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(imageSrc);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        // Compute luminance & contrast stretch
        let minL = 255;
        let maxL = 0;
        const lum = new Uint8Array(w * h);
        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          const l = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
          lum[p] = l;
          if (l < minL) minL = l;
          if (l > maxL) maxL = l;
        }
        const span = Math.max(1, maxL - minL);
        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          let v = ((lum[p] - minL) * 255) / span;
          // Boost contrast slightly around midpoint
          v = Math.max(0, Math.min(255, (v - 128) * 1.35 + 128));
          data[i] = v;
          data[i + 1] = v;
          data[i + 2] = v;
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(imageSrc);
      }
    };
    img.onerror = () => resolve(imageSrc);
    img.src = imageSrc;
  });
}

/**
 * Runs 100% local on-device Tesseract OCR on a nutrition facts label image
 * and returns deterministic Per-100g & Per-Serving nutrition breakdown.
 */
export async function analyzeNutritionLabelImage(
  imageSrc: string,
  onProgress?: (status: string) => void
): Promise<NutritionLabelAnalysis> {
  onProgress?.('Enhancing label contrast...');
  const processedSrc = await preprocessLabelImageForOcr(imageSrc);

  onProgress?.('Loading on-device OCR engine...');
  const { createWorker, PSM } = await import('tesseract.js');

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';

  let worker;
  try {
    worker = await createWorker('eng', 1, {
      workerPath: origin ? `${origin}/tesseract/worker.min.js` : undefined,
      corePath: origin ? `${origin}/tesseract/` : undefined,
      langPath: origin ? `${origin}/tesseract` : undefined,
    });
  } catch {
    worker = await createWorker('eng');
  }

  try {
    onProgress?.('Reading nutrition table...');
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const pass1 = await worker.recognize(processedSrc);
    let combinedText = pass1.data.text || '';

    const firstParse = parseNutritionLabelText(combinedText);
    if (firstParse.confidence !== 'HIGH') {
      onProgress?.('Running second-pass table scan...');
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const pass2 = await worker.recognize(processedSrc);
      combinedText = `${combinedText}\n${pass2.data.text || ''}`;
    }

    return parseNutritionLabelText(combinedText);
  } finally {
    await worker.terminate();
  }
}
