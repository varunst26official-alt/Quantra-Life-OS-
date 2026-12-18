import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { OtaCheckResult, otaUpdaterService } from '@/services/otaUpdaterService';

export const OtaUpdateBanner: React.FC = () => {
  const [available, setAvailable] = useState<OtaCheckResult | null>(null);
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    void otaUpdaterService.notifyAppReady();
    if (!otaUpdaterService.isSupported()) return;

    const timer = setTimeout(() => {
      void otaUpdaterService.checkForUpdate().then((res) => {
        if (res?.updateAvailable) {
          setAvailable(res);
        }
      });
    }, 3500);

    return () => clearTimeout(timer);
  }, []);

  if (!available || dismissed) return null;

  const sizeMb =
    available.sizeBytes > 0
      ? `${(available.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
      : 'Compact';

  const handleApply = async () => {
    setApplying(true);
    setErrorMsg(null);
    const ok = await otaUpdaterService.downloadAndApply(available);
    if (!ok) {
      setErrorMsg('Download or verification failed. Please retry.');
      setApplying(false);
    }
  };

  return (
    <div className="fixed bottom-20 sm:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-[9990] rounded-2xl bg-slate-900 text-white border border-sky-400/40 shadow-2xl p-4 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-sky-500/20 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-sky-400" />
          </div>
          <div>
            <div className="text-xs font-extrabold">
              Quantra Update v{available.remoteVersion}
            </div>
            <div className="text-[10px] text-slate-300">
              Current v{available.currentVersion} • {sizeMb} OTA bundle
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          aria-label="Dismiss OTA update"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {available.notes && (
        <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
          {available.notes}
        </p>
      )}

      {errorMsg && (
        <p className="text-[11px] text-rose-400 font-semibold">{errorMsg}</p>
      )}

      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleApply}
          disabled={applying}
          className="flex-1 py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {applying ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Applying OTA...</span>
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              <span>Update Now</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
        >
          Later
        </button>
      </div>
    </div>
  );
};
