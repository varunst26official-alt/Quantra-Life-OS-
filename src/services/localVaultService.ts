import { Capacitor, registerPlugin } from '@capacitor/core';
import { encryptVaultJson, decryptVaultJson, isEncryptedVaultEnvelope } from './vaultCrypto';

export interface QuantraVaultPayload {
  schemaVersion: 1;
  updatedAt: string;
  deviceId: string;
  userEmail: string;
  userDisplayName?: string;
  folderName?: string;
  financeState: Record<string, any>;
  lifeosState: Record<string, any>;
  intelligenceState?: Record<string, any>;
  copilotState?: Record<string, any>;
}

export interface LocalVaultSummary {
  folderName: string;
  displayName: string;
  userKey: string;
  sizeBytes: number;
  updatedAt: number;
}

export interface LocalVaultStats {
  backend: 'ANDROID_NATIVE_VAULT' | 'LOCAL_STORAGE';
  locationLabel: string;
  sizeBytes: number;
  updatedAt: string | null;
}

interface NativeLocalVaultPlugin {
  writeVault(options: { key: string; data: string }): Promise<{ success: boolean; path: string; sizeBytes: number }>;
  readVault(options: { key: string }): Promise<{ exists: boolean; data?: string; sizeBytes?: number; updatedAt?: number }>;
  deleteVault(options: { key: string }): Promise<{ deleted: boolean }>;
  statVault(options: { key: string }): Promise<{ exists: boolean; path: string; sizeBytes: number; updatedAt: number }>;
  exportBackup(options: { fileName: string; data: string }): Promise<{ success: boolean; path: string }>;
  listVaults(): Promise<{
    vaults: Array<{
      key: string;
      folderName?: string;
      displayName?: string;
      userEmail?: string;
      sizeBytes: number;
      updatedAt: number;
    }>;
  }>;
}

const NativeLocalVault = registerPlugin<NativeLocalVaultPlugin>('LocalVault');

export async function writeLocalDeviceVault(
  userKey: string,
  payload: QuantraVaultPayload
): Promise<void> {
  const serialized = JSON.stringify(payload);

  // Always keep lightweight localStorage mirror for instant synchronous startup hydration
  try {
    localStorage.setItem(`${userKey}_finance`, JSON.stringify(payload.financeState));
    localStorage.setItem(`${userKey}_lifeos`, JSON.stringify(payload.lifeosState));
    localStorage.setItem(
      `${userKey}_vault_meta`,
      JSON.stringify({
        updatedAt: payload.updatedAt,
        deviceId: payload.deviceId,
        userDisplayName: payload.userDisplayName,
        folderName: payload.folderName,
        sizeBytes: serialized.length,
      })
    );
  } catch (err) {
    console.warn('[LocalVault] localStorage quota warning (native vault remains primary):', err);
  }

  if (!Capacitor.isNativePlatform()) return;

  try {
    await NativeLocalVault.writeVault({
      key: userKey,
      data: serialized,
    });
  } catch (err) {
    console.error('[LocalVault] Failed to write native device vault file:', err);
  }
}

export async function readLocalDeviceVault(
  userKey: string
): Promise<QuantraVaultPayload | null> {
  if (Capacitor.isNativePlatform()) {
    try {
      const result = await NativeLocalVault.readVault({ key: userKey });
      if (result.exists && result.data) {
        const parsed = JSON.parse(result.data) as QuantraVaultPayload;
        if (parsed && parsed.financeState && parsed.lifeosState) {
          return parsed;
        }
      }
    } catch {
      // File may not exist yet on first run or prior to migration
    }
  }

  // Fallback / migration from localStorage
  try {
    const finRaw = localStorage.getItem(`${userKey}_finance`);
    const lifeRaw = localStorage.getItem(`${userKey}_lifeos`);
    const metaRaw = localStorage.getItem(`${userKey}_vault_meta`);
    if (finRaw || lifeRaw) {
      const meta = metaRaw ? JSON.parse(metaRaw) : {};
      return {
        schemaVersion: 1,
        updatedAt: meta.updatedAt || new Date().toISOString(),
        deviceId: meta.deviceId || 'local_device',
        userEmail: userKey,
        financeState: finRaw ? JSON.parse(finRaw) : {},
        lifeosState: lifeRaw ? JSON.parse(lifeRaw) : {},
      };
    }
  } catch (err) {
    console.warn('[LocalVault] Failed reading fallback localStorage vault:', err);
  }

  return null;
}

export async function deleteLocalDeviceVault(userKey: string): Promise<void> {
  try {
    localStorage.removeItem(`${userKey}_finance`);
    localStorage.removeItem(`${userKey}_lifeos`);
    localStorage.removeItem(`${userKey}_vault_meta`);
  } catch {}

  if (!Capacitor.isNativePlatform()) return;
  try {
    await NativeLocalVault.deleteVault({ key: userKey });
  } catch {}
}

export async function listLocalDeviceVaults(): Promise<LocalVaultSummary[]> {
  const results = new Map<string, LocalVaultSummary>();

  if (Capacitor.isNativePlatform()) {
    try {
      const res = await NativeLocalVault.listVaults();
      for (const v of res.vaults || []) {
        const folderName =
          v.folderName ||
          v.key.replace(/^lifeos_usr_/, '').replace(/_local_device$/, '');
        results.set(v.key, {
          folderName,
          displayName: v.displayName || folderName,
          userKey: v.key,
          sizeBytes: v.sizeBytes || 0,
          updatedAt: v.updatedAt || Date.now(),
        });
      }
    } catch (err) {
      console.warn('[LocalVault] Native listVaults failed:', err);
    }
  }

  // Also scan localStorage for any local device vaults not yet listed
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.endsWith('_vault_meta')) continue;
      const userKey = k.replace(/_vault_meta$/, '');
      if (results.has(userKey)) continue;
      const metaRaw = localStorage.getItem(k);
      const meta = metaRaw ? JSON.parse(metaRaw) : {};
      const folderName =
        meta.folderName ||
        userKey.replace(/^lifeos_usr_/, '').replace(/_local_device$/, '');
      results.set(userKey, {
        folderName,
        displayName: meta.userDisplayName || folderName,
        userKey,
        sizeBytes: meta.sizeBytes || 0,
        updatedAt: meta.updatedAt ? new Date(meta.updatedAt).getTime() : Date.now(),
      });
    }
  } catch {}

  return Array.from(results.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getLocalVaultStats(userKey: string): Promise<LocalVaultStats> {
  let metaUpdatedAt: string | null = null;
  let localBytes = 0;

  try {
    const finRaw = localStorage.getItem(`${userKey}_finance`) || '';
    const lifeRaw = localStorage.getItem(`${userKey}_lifeos`) || '';
    const metaRaw = localStorage.getItem(`${userKey}_vault_meta`);
    localBytes = finRaw.length + lifeRaw.length;
    if (metaRaw) {
      const meta = JSON.parse(metaRaw);
      metaUpdatedAt = meta.updatedAt || null;
    }
  } catch {}

  if (Capacitor.isNativePlatform()) {
    try {
      const stat = await NativeLocalVault.statVault({ key: userKey });
      return {
        backend: 'ANDROID_NATIVE_VAULT',
        locationLabel: stat.path || `App Private Storage (quantra_vaults/${userKey}.json)`,
        sizeBytes: stat.sizeBytes || localBytes,
        updatedAt: stat.updatedAt ? new Date(stat.updatedAt).toISOString() : metaUpdatedAt,
      };
    } catch {
      return {
        backend: 'ANDROID_NATIVE_VAULT',
        locationLabel: `App Private Storage (quantra_vaults/${userKey}.json)`,
        sizeBytes: localBytes,
        updatedAt: metaUpdatedAt,
      };
    }
  }

  return {
    backend: 'LOCAL_STORAGE',
    locationLabel: 'Browser Local Storage',
    sizeBytes: localBytes,
    updatedAt: metaUpdatedAt,
  };
}

/**
 * Exports the user's vault as a portable JSON (or AES-GCM encrypted) backup file.
 */
export async function exportVaultBackupFile(
  payload: QuantraVaultPayload,
  passphrase?: string
): Promise<{ fileName: string; savedLocation: string; encrypted: boolean }> {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const encrypted = Boolean(passphrase && passphrase.trim().length > 0);
  const fileName = encrypted
    ? `quantra-encrypted-backup-${dateStamp}.quantra.json`
    : `quantra-backup-${dateStamp}.json`;

  const rawJson = JSON.stringify(payload, null, 2);
  const outputContent = encrypted
    ? JSON.stringify(await encryptVaultJson(rawJson, passphrase!.trim()), null, 2)
    : rawJson;

  if (Capacitor.isNativePlatform()) {
    const res = await NativeLocalVault.exportBackup({
      fileName,
      data: outputContent,
    });
    return {
      fileName,
      savedLocation: res.path || `QuantraBackups/${fileName}`,
      encrypted,
    };
  }

  // Web browser download
  const blob = new Blob([outputContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return {
    fileName,
    savedLocation: `Browser Downloads (${fileName})`,
    encrypted,
  };
}

/**
 * Parses and optionally decrypts an imported backup file string into a QuantraVaultPayload.
 */
export async function parseImportedBackup(
  rawText: string,
  passphrase?: string
): Promise<QuantraVaultPayload> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Invalid backup file: not valid JSON.');
  }

  if (isEncryptedVaultEnvelope(parsed)) {
    if (!passphrase || !passphrase.trim()) {
      throw new Error('ENCRYPTED_BACKUP_NEEDS_PASSPHRASE');
    }
    const decryptedText = await decryptVaultJson(parsed, passphrase.trim());
    parsed = JSON.parse(decryptedText);
  }

  const candidate = parsed as Partial<QuantraVaultPayload>;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !candidate.financeState ||
    !candidate.lifeosState
  ) {
    throw new Error('Invalid Quantra backup format: missing financeState or lifeosState.');
  }

  return {
    schemaVersion: 1,
    updatedAt: candidate.updatedAt || new Date().toISOString(),
    deviceId: candidate.deviceId || 'imported_backup',
    userEmail: candidate.userEmail || 'local@quantra.device',
    financeState: candidate.financeState,
    lifeosState: candidate.lifeosState,
  };
}
