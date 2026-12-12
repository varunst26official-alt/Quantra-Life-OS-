import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { playNotificationSound } from '@/utils/soundEffects';

export interface WaterReminderSettings {
  enabled: boolean;
  intervalMinutes: 45 | 60 | 90 | 120 | 180;
  startHour: number; // 0..23
  endHour: number;   // 1..24
}

const WATER_REMINDER_KEY = 'quantra_water_reminders_v1';
const WATER_NOTIF_IDS = Array.from({ length: 24 }, (_, i) => 3001 + i);

const DEFAULT_WATER_SETTINGS: WaterReminderSettings = {
  enabled: false,
  intervalMinutes: 60,
  startHour: 8,
  endHour: 22,
};

let activeWebTimer: number | null = null;

export function getWaterReminderSettings(): WaterReminderSettings {
  if (typeof window === 'undefined') return DEFAULT_WATER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(WATER_REMINDER_KEY);
    if (!raw) return DEFAULT_WATER_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<WaterReminderSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      intervalMinutes: ([45, 60, 90, 120, 180].includes(Number(parsed.intervalMinutes))
        ? parsed.intervalMinutes
        : 60) as WaterReminderSettings['intervalMinutes'],
      startHour:
        typeof parsed.startHour === 'number' && parsed.startHour >= 0 && parsed.startHour <= 23
          ? parsed.startHour
          : 8,
      endHour:
        typeof parsed.endHour === 'number' && parsed.endHour >= 1 && parsed.endHour <= 24
          ? parsed.endHour
          : 22,
    };
  } catch {
    return DEFAULT_WATER_SETTINGS;
  }
}

export function saveWaterReminderSettings(settings: WaterReminderSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WATER_REMINDER_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export async function cancelWaterReminders(): Promise<void> {
  if (activeWebTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(activeWebTimer);
    activeWebTimer = null;
  }
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: WATER_NOTIF_IDS.map((id) => ({ id })),
      });
    } catch {
      // Ignore native cancel failures
    }
  }
}

export async function triggerWaterReminderNotification(
  remainingLiters: number,
  onInAppToast?: (msg: string) => void
): Promise<void> {
  playNotificationSound();
  const body =
    remainingLiters > 0
      ? `Time to hydrate! Drink 250ml water (${remainingLiters.toFixed(2)}L left to hit your daily goal).`
      : 'Stay hydrated! Keep sipping water to maintain your daily hydration goal.';

  onInAppToast?.(`💧 ${body}`);

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('Quantra Hydration Reminder', { body });
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
}

export async function scheduleWaterReminders(
  settings: WaterReminderSettings,
  getWaterState: () => { logged: number; target: number },
  onInAppToast?: (msg: string) => void
): Promise<{ permissionGranted: boolean }> {
  saveWaterReminderSettings(settings);
  await cancelWaterReminders();

  if (!settings.enabled) {
    return { permissionGranted: true };
  }

  let permissionGranted = true;

  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        permissionGranted = req.display === 'granted';
      }
      if (permissionGranted) {
        const now = Date.now();
        const notifications = [];
        const stepMs = settings.intervalMinutes * 60 * 1000;
        // Schedule upcoming reminders across the active day window (up to 16 slots)
        for (let i = 1; i <= 16; i++) {
          const triggerTime = new Date(now + i * stepMs);
          const hour = triggerTime.getHours();
          if (hour >= settings.startHour && hour < settings.endHour) {
            const { logged, target } = getWaterState();
            const remaining = Math.max(0, target - logged);
            notifications.push({
              id: 3000 + i,
              title: '💧 Hydration Reminder',
              body:
                remaining > 0
                  ? `Drink 250ml water — ${remaining.toFixed(2)}L left to reach your ${target}L goal.`
                  : 'Keep up your hydration streak!',
              schedule: { at: triggerTime },
            });
          }
        }
        if (notifications.length > 0) {
          await LocalNotifications.schedule({ notifications });
        }
      }
    } catch {
      permissionGranted = false;
    }
  } else if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      try {
        const res = await Notification.requestPermission();
        permissionGranted = res === 'granted';
      } catch {
        permissionGranted = false;
      }
    } else {
      permissionGranted = Notification.permission === 'granted';
    }
  }

  // Active in-app interval for both Web and open Android WebView
  if (typeof window !== 'undefined') {
    activeWebTimer = window.setInterval(() => {
      const hour = new Date().getHours();
      if (hour < settings.startHour || hour >= settings.endHour) return;
      const { logged, target } = getWaterState();
      if (target > 0 && logged >= target) return;
      const remaining = Math.max(0, target - logged);
      void triggerWaterReminderNotification(remaining, onInAppToast);
    }, settings.intervalMinutes * 60 * 1000);
  }

  return { permissionGranted };
}
