import { Capacitor, registerPlugin } from '@capacitor/core';

export interface OtaStatus {
  bundledVersion: string;
  activeOtaVersion: string;
  currentVersion: string;
  pendingVersion: string;
  manifestUrl: string;
  lastCheckedAt: number;
}

export interface OtaCheckResult {
  updateAvailable: boolean;
  currentVersion: string;
  remoteVersion: string;
  bundleUrl: string;
  sha256: string;
  notes: string;
  sizeBytes: number;
}

interface OtaUpdaterPluginInterface {
  getOtaStatus(): Promise<OtaStatus>;
  notifyAppReady(): Promise<{ confirmed: boolean; currentVersion: string }>;
  checkForUpdate(options?: { manifestUrl?: string }): Promise<OtaCheckResult>;
  downloadAndApplyUpdate(options: {
    bundleUrl: string;
    version: string;
    sha256: string;
  }): Promise<{ applied: boolean; version: string }>;
  rollbackToBundled(): Promise<{ rolledBack: boolean }>;
}

const OtaUpdater = registerPlugin<OtaUpdaterPluginInterface>('OtaUpdater');

export const otaUpdaterService = {
  isSupported(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  },

  async notifyAppReady(): Promise<void> {
    if (!this.isSupported()) return;
    try {
      await OtaUpdater.notifyAppReady();
    } catch {
      // Non-fatal on web or unsupported builds
    }
  },

  async getStatus(): Promise<OtaStatus | null> {
    if (!this.isSupported()) return null;
    try {
      return await OtaUpdater.getOtaStatus();
    } catch {
      return null;
    }
  },

  async checkForUpdate(manifestUrl?: string): Promise<OtaCheckResult | null> {
    if (!this.isSupported()) return null;
    try {
      return await OtaUpdater.checkForUpdate(manifestUrl ? { manifestUrl } : undefined);
    } catch {
      return null;
    }
  },

  async downloadAndApply(check: OtaCheckResult): Promise<boolean> {
    if (!this.isSupported() || !check.bundleUrl || !check.remoteVersion) return false;
    try {
      const res = await OtaUpdater.downloadAndApplyUpdate({
        bundleUrl: check.bundleUrl,
        version: check.remoteVersion,
        sha256: check.sha256 || '',
      });
      return Boolean(res?.applied);
    } catch {
      return false;
    }
  },

  async rollbackToBundled(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await OtaUpdater.rollbackToBundled();
      return Boolean(res?.rolledBack);
    } catch {
      return false;
    }
  },
};
