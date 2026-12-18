import { Capacitor, registerPlugin } from '@capacitor/core';
import { AppUsageRecord, RehabOverrideLog, RehabRule } from '@/types/screenTime';
import { categorizeAndroidPackage } from './screenTimeClassifier';

export interface ScreenMonitorPlugin {
  isUsageAccessGranted(): Promise<{ granted: boolean }>;
  openUsageAccessSettings(): Promise<{ opened: boolean }>;
  isOverlayPermissionGranted(): Promise<{ granted: boolean }>;
  openOverlaySettings(): Promise<{ opened: boolean }>;
  getTodayAppUsage(): Promise<{
    apps: Array<{
      packageName: string;
      appName: string;
      totalMinutes: number;
      launchCount: number;
      longestSessionMinutes: number;
      morningMinutes: number;
      afternoonMinutes: number;
      eveningMinutes: number;
      lateNightMinutes: number;
      lastUsedTimestamp: number;
      iconDataUrl?: string;
    }>;
  }>;
  syncRehabRules(options: { rulesJson: string; serviceEnabled: boolean }): Promise<{ synced: boolean }>;
  getOverrideLogs(): Promise<{ logs: RehabOverrideLog[] }>;
}

const ScreenMonitor = registerPlugin<ScreenMonitorPlugin>('ScreenMonitor');

export const nativeScreenMonitor = {
  isSupported(): boolean {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  },

  async isUsageAccessGranted(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await ScreenMonitor.isUsageAccessGranted();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  },

  async openUsageAccessSettings(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await ScreenMonitor.openUsageAccessSettings();
      return Boolean(res?.opened);
    } catch {
      return false;
    }
  },

  async isOverlayPermissionGranted(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await ScreenMonitor.isOverlayPermissionGranted();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  },

  async openOverlaySettings(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await ScreenMonitor.openOverlaySettings();
      return Boolean(res?.opened);
    } catch {
      return false;
    }
  },

  async fetchTodayAppUsage(): Promise<AppUsageRecord[]> {
    if (!this.isSupported()) return [];
    try {
      const res = await ScreenMonitor.getTodayAppUsage();
      const rawApps = Array.isArray(res?.apps) ? res.apps : [];
      return rawApps.map((a) => ({
        packageName: a.packageName,
        appName: a.appName || a.packageName,
        category: categorizeAndroidPackage(a.packageName, a.appName),
        totalMinutes: Math.max(0, Math.round(a.totalMinutes || 0)),
        launchCount: Math.max(1, Math.round(a.launchCount || 1)),
        longestSessionMinutes: Math.max(1, Math.round(a.longestSessionMinutes || 1)),
        buckets: {
          MORNING: Math.max(0, Math.round(a.morningMinutes || 0)),
          AFTERNOON: Math.max(0, Math.round(a.afternoonMinutes || 0)),
          EVENING: Math.max(0, Math.round(a.eveningMinutes || 0)),
          LATE_NIGHT: Math.max(0, Math.round(a.lateNightMinutes || 0)),
        },
        lastUsedTimestamp: a.lastUsedTimestamp || Date.now(),
        iconDataUrl: a.iconDataUrl || undefined,
      }));
    } catch {
      return [];
    }
  },

  async syncRehabRules(rules: RehabRule[], serviceEnabled: boolean): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const res = await ScreenMonitor.syncRehabRules({
        rulesJson: JSON.stringify(rules),
        serviceEnabled,
      });
      return Boolean(res?.synced);
    } catch {
      return false;
    }
  },

  async fetchOverrideLogs(): Promise<RehabOverrideLog[]> {
    if (!this.isSupported()) return [];
    try {
      const res = await ScreenMonitor.getOverrideLogs();
      return Array.isArray(res?.logs) ? res.logs : [];
    } catch {
      return [];
    }
  },
};
