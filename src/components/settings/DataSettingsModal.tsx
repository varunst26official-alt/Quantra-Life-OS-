import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import {
  X,
  HardDrive,
  Cloud,
  ShieldCheck,
  RefreshCw,
  Download,
  Upload,
  Lock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { usePreferencesStore, StorageMode } from '@/stores/preferencesStore';
import { useModalDismiss } from '@/hooks/useModalDismiss';
import {
  buildCurrentVaultPayload,
  getUserStorageKey,
  hydrateStoresFromVault,
  syncActiveStorageNow,
  switchStorageModeWithMigration,
} from '@/services/userStorage';
import {
  exportVaultBackupFile,
  getLocalVaultStats,
  LocalVaultStats,
  parseImportedBackup,
} from '@/services/localVaultService';
import {
  hasValidDriveToken,
  startGoogleDriveOAuthFlow,
} from '@/services/googleDriveStorage';

interface DataSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataSettingsModal: React.FC<DataSettingsModalProps> = ({ isOpen, onClose }) => {
  const isNativeMobile = Capacitor.isNativePlatform();
  const { user, isDemoMode } = useAuthStore();
  const {
    storageMode,
    lastSyncedAt,
    lastSyncError,
    pendingDriveSync,
    encryptionEnabled,
    googleDriveEmail,
    setEncryptionEnabled,
    clearGoogleDriveAuth,
  } = usePreferencesStore();

  const { overlayProps, contentProps } = useModalDismiss(isOpen, onClose, 'data-settings');
  const dragControls = useDragControls();

  const [stats, setStats] = useState<LocalVaultStats | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Backup / Encryption Passphrase
  const [passphrase, setPassphrase] = useState('');
  const [pendingImportText, setPendingImportText] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    setStatusMessage(null);
    const key = getUserStorageKey(user);
    void getLocalVaultStats(key).then(setStats);
  }, [isOpen, user, lastSyncedAt, storageMode]);

  const refreshStats = async () => {
    if (!user) return;
    const key = getUserStorageKey(user);
    setStats(await getLocalVaultStats(key));
  };

  const handleSelectMode = async (mode: StorageMode) => {
    if (mode === storageMode) return;
    if (isDemoMode) {
      setStatusMessage({
        type: 'info',
        text: 'Demo mode uses sample data. Sign in with your own local or Drive profile to change storage.',
      });
      return;
    }
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const res = await switchStorageModeWithMigration(user, mode, passphrase || undefined);
      setStatusMessage({
        type: res.success ? 'success' : 'info',
        text: res.message,
      });
      await refreshStats();
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const res = await syncActiveStorageNow(user, passphrase || undefined);
      setStatusMessage({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
      await refreshStats();
    } finally {
      setIsBusy(false);
    }
  };

  const handleConnectDriveOAuth = async () => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const res = await startGoogleDriveOAuthFlow();
      if (!res.success) {
        setStatusMessage({
          type: 'error',
          text: res.error || 'Could not connect Google Drive.',
        });
        return;
      }
      if (res.email) {
        setStatusMessage({
          type: 'success',
          text: `Connected Google Drive (${res.email}). Syncing your vault now...`,
        });
        await switchStorageModeWithMigration(user, 'GOOGLE_DRIVE', passphrase || undefined);
        await refreshStats();
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const payload = buildCurrentVaultPayload(user);
      const effectivePass = encryptionEnabled && passphrase.trim() ? passphrase.trim() : undefined;
      const result = await exportVaultBackupFile(payload, effectivePass);
      setStatusMessage({
        type: 'success',
        text: `${result.encrypted ? 'Encrypted' : 'JSON'} backup saved: ${result.savedLocation}`,
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Failed to export backup.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    e.target.value = '';
    await processImportText(text, passphrase || undefined);
  };

  const processImportText = async (rawText: string, pass?: string) => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const imported = await parseImportedBackup(rawText, pass);
      await hydrateStoresFromVault(user, imported);
      setPendingImportText(null);
      setStatusMessage({
        type: 'success',
        text: 'Backup restored successfully! All transactions, assets, tasks, and wellness logs updated.',
      });
      await refreshStats();
    } catch (err: any) {
      if (err?.message === 'ENCRYPTED_BACKUP_NEEDS_PASSPHRASE') {
        setPendingImportText(rawText);
        setStatusMessage({
          type: 'info',
          text: 'This backup is encrypted. Enter your passphrase above and click "Decrypt & Restore".',
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: err?.message || 'Could not restore backup file.',
        });
      }
    } finally {
      setIsBusy(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const driveConnected = hasValidDriveToken();

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          {...overlayProps}
          className="fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: '100%', opacity: 0.9 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.9 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 450) {
                onClose();
              }
            }}
            {...contentProps}
            data-testid="data-settings-modal"
            className="w-full sm:max-w-lg max-h-[92dvh] bg-white rounded-t-[28px] sm:rounded-3xl shadow-2xl border border-[#e4e9f1] flex flex-col overflow-hidden pb-safe-bottom"
          >
            {/* Mobile Drag Handle */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="sm:hidden flex justify-center pt-3 pb-1.5 shrink-0 touch-none cursor-grab active:cursor-grabbing"
            >
              <div className="w-12 h-1.5 rounded-full bg-slate-300" />
            </div>

            {/* Header */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="px-5 py-3.5 sm:py-4 border-b border-[#e4e9f1] flex items-center justify-between bg-gradient-to-r from-[#17365d] to-[#234a7c] text-white shrink-0 touch-none sm:touch-auto"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <HardDrive className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                    Data & Storage Settings
                  </h2>
                  <p className="text-[11px] text-white/80 font-medium">
                    Choose where your personal data lives & syncs
                  </p>
                </div>
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onClose}
                aria-label="Close Data Settings"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 pb-[max(2.25rem,env(safe-area-inset-bottom,0px))] sm:pb-6 overflow-y-auto overscroll-contain space-y-4 text-xs">
              {/* Status Alert */}
              {statusMessage && (
                <div
                  className={`p-3 rounded-2xl border flex items-start gap-2 font-semibold ${
                    statusMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : statusMessage.type === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {statusMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}

              {/* Active Vault Telemetry */}
              <div className="p-3.5 rounded-2xl bg-[#f7f9fc] border border-[#e4e9f1] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6f7c91]">
                    Active Vault Status
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">
                    {storageMode === 'LOCAL_ONLY'
                      ? 'Device Only'
                      : storageMode === 'GOOGLE_DRIVE'
                      ? 'Google Drive'
                      : 'Quantra Cloud'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-white p-2.5 rounded-xl border border-[#e4e9f1]">
                    <span className="text-[#6f7c91] block font-semibold">Vault Size</span>
                    <span className="font-extrabold text-[#243047]">
                      {stats ? formatBytes(stats.sizeBytes) : '—'}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-[#e4e9f1]">
                    <span className="text-[#6f7c91] block font-semibold">Last Saved / Synced</span>
                    <span className="font-extrabold text-[#243047]">
                      {lastSyncedAt
                        ? new Date(lastSyncedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Just now'}
                    </span>
                  </div>
                </div>

                {stats && (
                  <div className="text-[11px] text-[#6f7c91] truncate font-medium">
                    Location: <span className="text-[#243047] font-semibold">{stats.locationLabel}</span>
                  </div>
                )}

                {pendingDriveSync && (
                  <div className="text-[11px] text-amber-700 font-bold">
                    Offline changes queued — will sync to Google Drive automatically when online.
                  </div>
                )}

                {lastSyncError && (
                  <div className="text-[11px] text-rose-600 font-semibold">{lastSyncError}</div>
                )}
              </div>

              {/* Storage Destination Selector */}
              <div className="space-y-2">
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6f7c91]">
                  Choose Storage Location
                </label>

                {isNativeMobile && (
                  <button
                    type="button"
                    disabled={isBusy}
                    data-testid="storage-option-local"
                    onClick={() => handleSelectMode('LOCAL_ONLY')}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                      storageMode === 'LOCAL_ONLY'
                        ? 'border-[#17365d] bg-[#f2f6fc] ring-2 ring-[#17365d]/15'
                        : 'border-[#e4e9f1] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                      <HardDrive className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#243047]">On This Device Only</span>
                        {storageMode === 'LOCAL_ONLY' && (
                          <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6f7c91] mt-0.5">
                        100% private on-device vault. Zero server uploads. Export backups anytime.
                      </p>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isBusy}
                  data-testid="storage-option-gdrive"
                  onClick={() => handleSelectMode('GOOGLE_DRIVE')}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                    storageMode === 'GOOGLE_DRIVE'
                      ? 'border-[#17365d] bg-[#f2f6fc] ring-2 ring-[#17365d]/15'
                      : 'border-[#e4e9f1] bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                    <Cloud className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[#243047]">My Google Drive (Private App Folder)</span>
                      {storageMode === 'GOOGLE_DRIVE' && (
                        <span className="text-[10px] font-extrabold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6f7c91] mt-0.5">
                      Offline-first local cache synced privately to your own Google Drive <code className="font-mono">appDataFolder</code>.
                    </p>
                  </div>
                </button>
              </div>

              {/* Google Drive Connection Controls */}
              {storageMode === 'GOOGLE_DRIVE' && (
                <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-blue-950 flex items-center gap-1.5">
                      <Cloud className="w-4 h-4 text-blue-600" />
                      <span>
                        {driveConnected
                          ? `Connected: ${googleDriveEmail}`
                          : 'Google Drive Not Linked Yet'}
                      </span>
                    </span>
                    {driveConnected && (
                      <button
                        type="button"
                        onClick={clearGoogleDriveAuth}
                        className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleSyncNow}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#17365d] hover:bg-[#122b4a] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                      <span>Sync Now</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={handleConnectDriveOAuth}
                      className="py-2 px-3 rounded-xl bg-white border border-blue-300 text-blue-800 font-bold hover:bg-blue-100/60 cursor-pointer disabled:opacity-50"
                    >
                      {driveConnected ? 'Reconnect Google' : 'Connect Google'}
                    </button>
                  </div>
                </div>
              )}

              {/* Encryption & Portable Backups */}
              <div className="p-3.5 rounded-2xl bg-[#faf8f4] border border-[#e8dfcf] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#9e783e]" />
                    <span className="font-extrabold text-[#243047]">
                      Portable Backup & AES-256 Encryption
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#243047]">
                    <input
                      type="checkbox"
                      checked={encryptionEnabled}
                      onChange={(e) => setEncryptionEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-[#17365d]"
                    />
                    <span>Encrypt</span>
                  </label>
                </div>

                {(encryptionEnabled || pendingImportText) && (
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      placeholder="Backup encryption passphrase"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-[#e4d9c7] text-xs font-semibold text-slate-900"
                    />
                  </div>
                )}

                {pendingImportText && (
                  <button
                    type="button"
                    onClick={() => processImportText(pendingImportText, passphrase)}
                    className="w-full py-2 rounded-xl bg-[#9e783e] text-white font-bold cursor-pointer"
                  >
                    Decrypt & Restore Selected Backup
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    data-testid="export-backup-btn"
                    onClick={handleExportBackup}
                    className="py-2.5 px-3 rounded-xl bg-white border border-[#ded3bf] hover:bg-[#f4efe4] text-[#243047] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#9e783e]" />
                    <span>Export Backup</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    data-testid="import-backup-btn"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-3 rounded-xl bg-white border border-[#ded3bf] hover:bg-[#f4efe4] text-[#243047] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#17365d]" />
                    <span>Restore File</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChosen}
                    className="hidden"
                  />
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
};
