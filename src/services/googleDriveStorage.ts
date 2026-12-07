import { Capacitor, registerPlugin } from '@capacitor/core';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { QuantraVaultPayload } from './localVaultService';
import { encryptVaultJson, decryptVaultJson, isEncryptedVaultEnvelope } from './vaultCrypto';
import { getGoogleOAuthRedirectUri } from './googleOAuthRedirect';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const VAULT_FILENAME = 'quantra_lifeos_vault_v1.json';
const DEFAULT_WEB_CLIENT_ID =
  '121130389984-l7vhkr1j4nf2ccsvakukuhpacpb4g74p.apps.googleusercontent.com';

interface NativeGoogleDriveAuthPlugin {
  checkEnvironment(): Promise<{
    hasGooglePlayServices: boolean;
    deviceAccountCount: number;
    suggestedEmail?: string;
  }>;
  signInWithGoogle(): Promise<{
    accessToken: string;
    refreshToken?: string;
    expiresIn: number;
    email?: string;
    displayName?: string;
  }>;
  refreshAccessToken(options: { refreshToken: string }): Promise<{
    accessToken: string;
    expiresIn: number;
  }>;
  openOAuthBrowser(options: { authUrl: string }): Promise<{ launched: boolean }>;
}

const NativeGoogleDriveAuth = registerPlugin<NativeGoogleDriveAuthPlugin>('GoogleDriveAuth');

export interface DriveSyncResult {
  success: boolean;
  action: 'UPLOADED' | 'RESTORED' | 'NO_CHANGE' | 'QUEUED_OFFLINE' | 'AUTH_REQUIRED' | 'ERROR';
  updatedAt?: string;
  fileId?: string;
  message?: string;
  remotePayload?: QuantraVaultPayload;
}

export function getConfiguredGoogleClientId(): string {
  const custom = usePreferencesStore.getState().customGoogleClientId;
  if (custom && custom.trim()) return custom.trim();
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID) {
    return String(import.meta.env.VITE_GOOGLE_CLIENT_ID).trim();
  }
  return DEFAULT_WEB_CLIENT_ID;
}

export async function getNativeGoogleEnvironment(): Promise<{
  hasGooglePlayServices: boolean;
  deviceAccountCount: number;
  suggestedEmail?: string;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { hasGooglePlayServices: false, deviceAccountCount: 0 };
  }
  try {
    return await NativeGoogleDriveAuth.checkEnvironment();
  } catch {
    return { hasGooglePlayServices: false, deviceAccountCount: 0 };
  }
}

export function hasValidDriveToken(): boolean {
  const { googleDriveAccessToken, googleDriveTokenExpiry, googleDriveRefreshToken } =
    usePreferencesStore.getState();
  if (!googleDriveAccessToken && !googleDriveRefreshToken) return false;
  if (googleDriveAccessToken && (!googleDriveTokenExpiry || Date.now() < googleDriveTokenExpiry - 60_000)) {
    return true;
  }
  return Boolean(Capacitor.isNativePlatform() && googleDriveRefreshToken);
}

async function ensureFreshAccessToken(): Promise<string | null> {
  const prefs = usePreferencesStore.getState();
  const isFresh =
    prefs.googleDriveAccessToken &&
    (!prefs.googleDriveTokenExpiry || Date.now() < prefs.googleDriveTokenExpiry - 60_000);

  if (isFresh && prefs.googleDriveAccessToken) {
    return prefs.googleDriveAccessToken;
  }

  if (Capacitor.isNativePlatform() && prefs.googleDriveRefreshToken) {
    try {
      const refreshed = await NativeGoogleDriveAuth.refreshAccessToken({
        refreshToken: prefs.googleDriveRefreshToken,
      });
      prefs.setGoogleDriveAuth({
        accessToken: refreshed.accessToken,
        tokenExpiry: Date.now() + (refreshed.expiresIn || 3600) * 1000,
      });
      return refreshed.accessToken;
    } catch (err) {
      console.warn('[GoogleDrive] Silent token refresh failed:', err);
    }
  }

  return null;
}

/**
 * Verifies a Google OAuth2 Access Token against Google's userinfo endpoint
 * and persists the connected Drive email & optional refresh token.
 */
export async function connectDriveWithAccessToken(
  accessToken: string,
  expiresInSeconds = 3600,
  refreshToken?: string
): Promise<{ success: boolean; email?: string; name?: string; error?: string }> {
  const cleanToken = accessToken.trim();
  if (!cleanToken) {
    return { success: false, error: 'Access token cannot be empty.' };
  }

  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${cleanToken}` },
    });

    if (!res.ok) {
      return {
        success: false,
        error: `Google rejected the session (HTTP ${res.status}).`,
      };
    }

    const info = await res.json();
    const email = info.email || 'google-drive-user@gmail.com';
    const name = info.name || info.given_name || undefined;

    usePreferencesStore.getState().setGoogleDriveAuth({
      email,
      accessToken: cleanToken,
      refreshToken: refreshToken ?? usePreferencesStore.getState().googleDriveRefreshToken,
      tokenExpiry: Date.now() + expiresInSeconds * 1000,
    });

    return { success: true, email, name };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while verifying Google account.',
    };
  }
}

/**
 * 1-Tap Google Sign-In for Drive Sync:
 * - On Android: Google Play Services sign-in returning tokens directly into the app.
 * - On Web: Browser OAuth2 redirect using Web Client ID.
 */
export async function startGoogleDriveOAuthFlow(): Promise<{
  success: boolean;
  launched?: boolean;
  email?: string;
  name?: string;
  error?: string;
}> {
  if (Capacitor.getPlatform() === 'android') {
    try {
      const nativeAuth = await NativeGoogleDriveAuth.signInWithGoogle();
      if (nativeAuth.email) {
        usePreferencesStore.getState().setGoogleDriveAuth({
          email: nativeAuth.email,
          accessToken: nativeAuth.accessToken,
          refreshToken: nativeAuth.refreshToken || nativeAuth.email,
          tokenExpiry: Date.now() + (nativeAuth.expiresIn || 3300) * 1000,
        });
        return {
          success: true,
          email: nativeAuth.email,
          name: nativeAuth.displayName,
        };
      }
      const verified = await connectDriveWithAccessToken(
        nativeAuth.accessToken,
        nativeAuth.expiresIn || 3300,
        nativeAuth.refreshToken
      );
      if (!verified.success || !verified.email) {
        return { success: false, error: verified.error || 'Could not verify Google account.' };
      }
      return {
        success: true,
        email: verified.email,
        name: verified.name,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Google Sign-In was cancelled or failed.',
      };
    }
  }

  const clientId = getConfiguredGoogleClientId();
  const redirectUri = getGoogleOAuthRedirectUri(window.location.href);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: `${DRIVE_SCOPE} email profile`,
    include_granted_scopes: 'true',
    prompt: 'select_account consent',
  });

  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  return { success: true, launched: true };
}

/**
 * Parses OAuth2 implicit token returned in URL hash after browser redirect (Web).
 */
export async function consumeGoogleOAuthHashIfPresent(): Promise<{
  connected: boolean;
  email?: string;
  name?: string;
}> {
  if (typeof window === 'undefined' || !window.location.hash) return { connected: false };
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash.includes('access_token=')) return { connected: false };

  const params = new URLSearchParams(hash);
  const token = params.get('access_token');
  const expiresIn = Number(params.get('expires_in') || 3600);
  if (!token) return { connected: false };

  const result = await connectDriveWithAccessToken(token, expiresIn);
  if (result.success) {
    usePreferencesStore.getState().setStorageMode('GOOGLE_DRIVE', true);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return { connected: true, email: result.email, name: result.name };
  }
  return { connected: false };
}

async function findVaultFileInAppData(
  accessToken: string
): Promise<{ id: string; modifiedTime?: string } | null> {
  const query = encodeURIComponent(`name = '${VAULT_FILENAME}' and trashed = false`);
  const url = `${DRIVE_FILES_API}?spaces=appDataFolder&q=${query}&fields=files(id,name,modifiedTime,size)&pageSize=1`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) {
    throw new Error('DRIVE_TOKEN_EXPIRED');
  }
  if (!res.ok) {
    throw new Error(`Drive list failed (${res.status})`);
  }

  const data = await res.json();
  if (Array.isArray(data.files) && data.files.length > 0) {
    return {
      id: data.files[0].id,
      modifiedTime: data.files[0].modifiedTime,
    };
  }
  return null;
}

/**
 * Downloads the user's vault from Google Drive `appDataFolder`.
 */
export async function pullVaultFromGoogleDrive(
  passphrase?: string
): Promise<DriveSyncResult> {
  const prefs = usePreferencesStore.getState();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      success: false,
      action: 'QUEUED_OFFLINE',
      message: 'Offline: using local device cache.',
    };
  }

  const token = await ensureFreshAccessToken();
  if (!token) {
    return {
      success: false,
      action: 'AUTH_REQUIRED',
      message: 'Please sign in with Google to sync Drive.',
    };
  }

  try {
    const existing = await findVaultFileInAppData(token);
    if (!existing) {
      return {
        success: true,
        action: 'NO_CHANGE',
        message: 'No existing Quantra vault found on Google Drive yet.',
      };
    }

    prefs.setGoogleDriveAuth({ fileId: existing.id });

    const mediaRes = await fetch(`${DRIVE_FILES_API}/${existing.id}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (mediaRes.status === 401) {
      throw new Error('DRIVE_TOKEN_EXPIRED');
    }
    if (!mediaRes.ok) {
      throw new Error(`Drive download failed (${mediaRes.status})`);
    }

    let rawObj = await mediaRes.json();
    if (isEncryptedVaultEnvelope(rawObj)) {
      if (!passphrase) {
        return {
          success: false,
          action: 'ERROR',
          message: 'Drive vault is encrypted. Enter your passphrase in Data Settings to restore.',
        };
      }
      const decrypted = await decryptVaultJson(rawObj, passphrase);
      rawObj = JSON.parse(decrypted);
    }

    const remotePayload = rawObj as QuantraVaultPayload;
    const nowIso = new Date().toISOString();
    prefs.setSyncStatus({
      lastSyncedAt: nowIso,
      lastSyncError: null,
      pendingDriveSync: false,
    });

    return {
      success: true,
      action: 'RESTORED',
      fileId: existing.id,
      updatedAt: remotePayload.updatedAt || existing.modifiedTime || nowIso,
      remotePayload,
    };
  } catch (err: any) {
    const msg =
      err?.message === 'DRIVE_TOKEN_EXPIRED'
        ? 'Google Drive session expired. Tap Reconnect Google in Data Settings.'
        : err?.message || 'Failed to read from Google Drive.';
    prefs.setSyncStatus({ lastSyncError: msg });
    return {
      success: false,
      action: err?.message === 'DRIVE_TOKEN_EXPIRED' ? 'AUTH_REQUIRED' : 'ERROR',
      message: msg,
    };
  }
}

/**
 * Uploads/updates the user's vault JSON inside Google Drive `appDataFolder`.
 */
export async function pushVaultToGoogleDrive(
  payload: QuantraVaultPayload,
  passphrase?: string
): Promise<DriveSyncResult> {
  const prefs = usePreferencesStore.getState();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    prefs.setSyncStatus({
      pendingDriveSync: true,
      lastSyncError: 'Offline: changes queued for next internet connection.',
    });
    return {
      success: false,
      action: 'QUEUED_OFFLINE',
      message: 'Saved locally. Will sync to Google Drive when online.',
    };
  }

  const token = await ensureFreshAccessToken();
  if (!token) {
    prefs.setSyncStatus({ pendingDriveSync: true });
    return {
      success: false,
      action: 'AUTH_REQUIRED',
      message: 'Connect your Google account to sync.',
    };
  }

  try {
    let fileId = prefs.googleDriveFileId;

    if (!fileId) {
      const found = await findVaultFileInAppData(token);
      fileId = found?.id || null;
    }

    const rawJson = JSON.stringify(payload);
    const bodyString =
      prefs.encryptionEnabled && passphrase
        ? JSON.stringify(await encryptVaultJson(rawJson, passphrase))
        : rawJson;

    const boundary = `quantra_boundary_${Date.now()}`;
    const metadata = fileId
      ? { name: VAULT_FILENAME, mimeType: 'application/json' }
      : { name: VAULT_FILENAME, parents: ['appDataFolder'], mimeType: 'application/json' };

    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(metadata),
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      bodyString,
      `--${boundary}--`,
    ].join('\r\n');

    const endpoint = fileId
      ? `${DRIVE_UPLOAD_API}/${fileId}?uploadType=multipart&fields=id,modifiedTime`
      : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,modifiedTime`;

    const res = await fetch(endpoint, {
      method: fileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    });

    if (res.status === 401) {
      throw new Error('DRIVE_TOKEN_EXPIRED');
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Drive upload failed (${res.status}): ${errText.slice(0, 120)}`);
    }

    const result = await res.json();
    const nowIso = new Date().toISOString();
    prefs.setGoogleDriveAuth({ fileId: result.id });
    prefs.setSyncStatus({
      lastSyncedAt: nowIso,
      lastSyncError: null,
      pendingDriveSync: false,
    });

    return {
      success: true,
      action: 'UPLOADED',
      fileId: result.id,
      updatedAt: nowIso,
    };
  } catch (err: any) {
    const msg =
      err?.message === 'DRIVE_TOKEN_EXPIRED'
        ? 'Google Drive session expired. Tap Reconnect Google in Data Settings.'
        : err?.message || 'Failed to sync to Google Drive.';
    prefs.setSyncStatus({
      pendingDriveSync: true,
      lastSyncError: msg,
    });
    return {
      success: false,
      action: err?.message === 'DRIVE_TOKEN_EXPIRED' ? 'AUTH_REQUIRED' : 'ERROR',
      message: msg,
    };
  }
}
