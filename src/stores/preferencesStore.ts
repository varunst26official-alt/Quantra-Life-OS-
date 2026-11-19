import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Capacitor } from '@capacitor/core';

export type StorageMode = 'LOCAL_ONLY' | 'GOOGLE_DRIVE' | 'QUANTRA_CLOUD';

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export interface AppPreferences {
  autoDetectionEnabled: boolean;
  setAutoDetectionEnabled: (enabled: boolean) => void;

  // Data Storage & Sync Architecture
  storageMode: StorageMode;
  hasChosenStorageMode: boolean;
  deviceId: string;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  pendingDriveSync: boolean;
  encryptionEnabled: boolean;

  // Personal Google Drive OAuth & File Metadata
  googleDriveEmail: string | null;
  googleDriveAccessToken: string | null;
  googleDriveRefreshToken: string | null;
  googleDriveTokenExpiry: number | null;
  googleDriveFileId: string | null;
  customGoogleClientId: string | null;

  setStorageMode: (mode: StorageMode, markChosen?: boolean) => void;
  setSyncStatus: (updates: {
    lastSyncedAt?: string | null;
    lastSyncError?: string | null;
    pendingDriveSync?: boolean;
  }) => void;
  setEncryptionEnabled: (enabled: boolean) => void;
  setGoogleDriveAuth: (auth: {
    email?: string | null;
    accessToken?: string | null;
    refreshToken?: string | null;
    tokenExpiry?: number | null;
    fileId?: string | null;
  }) => void;
  setCustomGoogleClientId: (clientId: string | null) => void;
  clearGoogleDriveAuth: () => void;
}

const defaultMode: StorageMode = Capacitor.isNativePlatform() ? 'LOCAL_ONLY' : 'QUANTRA_CLOUD';

export const usePreferencesStore = create<AppPreferences>()(
  persist(
    (set) => ({
      autoDetectionEnabled: false,
      setAutoDetectionEnabled: (enabled: boolean) => set({ autoDetectionEnabled: enabled }),

      storageMode: defaultMode,
      hasChosenStorageMode: false,
      deviceId: generateDeviceId(),
      lastSyncedAt: null,
      lastSyncError: null,
      pendingDriveSync: false,
      encryptionEnabled: false,

      googleDriveEmail: null,
      googleDriveAccessToken: null,
      googleDriveRefreshToken: null,
      googleDriveTokenExpiry: null,
      googleDriveFileId: null,
      customGoogleClientId: null,

      setStorageMode: (storageMode, markChosen = true) =>
        set({
          storageMode,
          ...(markChosen ? { hasChosenStorageMode: true } : {}),
          lastSyncError: null,
        }),

      setSyncStatus: (updates) =>
        set((state) => ({
          lastSyncedAt: updates.lastSyncedAt !== undefined ? updates.lastSyncedAt : state.lastSyncedAt,
          lastSyncError: updates.lastSyncError !== undefined ? updates.lastSyncError : state.lastSyncError,
          pendingDriveSync: updates.pendingDriveSync !== undefined ? updates.pendingDriveSync : state.pendingDriveSync,
        })),

      setEncryptionEnabled: (encryptionEnabled) => set({ encryptionEnabled }),

      setGoogleDriveAuth: (auth) =>
        set((state) => ({
          googleDriveEmail: auth.email !== undefined ? auth.email : state.googleDriveEmail,
          googleDriveAccessToken:
            auth.accessToken !== undefined ? auth.accessToken : state.googleDriveAccessToken,
          googleDriveRefreshToken:
            auth.refreshToken !== undefined ? auth.refreshToken : state.googleDriveRefreshToken,
          googleDriveTokenExpiry:
            auth.tokenExpiry !== undefined ? auth.tokenExpiry : state.googleDriveTokenExpiry,
          googleDriveFileId: auth.fileId !== undefined ? auth.fileId : state.googleDriveFileId,
        })),

      setCustomGoogleClientId: (customGoogleClientId) => set({ customGoogleClientId }),

      clearGoogleDriveAuth: () =>
        set({
          googleDriveEmail: null,
          googleDriveAccessToken: null,
          googleDriveRefreshToken: null,
          googleDriveTokenExpiry: null,
          googleDriveFileId: null,
          pendingDriveSync: false,
        }),
    }),
    {
      name: 'quantra-lifeos-preferences',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
