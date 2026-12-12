export interface TelemetryErrorEvent {
  timestamp: string;
  source: 'window' | 'promise' | 'react-boundary';
  message: string;
  stack?: string;
}

const MAX_BUFFER = 25;
const STORAGE_KEY = 'quantra_error_log';
let initialized = false;

export function reportClientError(
  source: TelemetryErrorEvent['source'],
  error: unknown
): void {
  const errObj = error instanceof Error ? error : new Error(String(error));
  const entry: TelemetryErrorEvent = {
    timestamp: new Date().toISOString(),
    source,
    message: errObj.message.slice(0, 300),
    stack: errObj.stack ? errObj.stack.split('\n').slice(0, 4).join('\n') : undefined,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const list: TelemetryErrorEvent[] = raw ? JSON.parse(raw) : [];
    list.unshift(entry);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_BUFFER)));
  } catch {
    // Ignore storage quota errors
  }

  const endpoint =
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_ERROR_REPORT_URL : undefined;
  if (endpoint && typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      void fetch(String(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never throw from telemetry
    }
  }
}

export function initErrorTelemetry(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('error', (event) => {
    reportClientError('window', event.error || event.message);
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError('promise', event.reason);
  });
}
