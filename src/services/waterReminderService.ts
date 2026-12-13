import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { playNotificationSound } from '@/utils/soundEffects';

export interface WaterReminderSettings {
  enabled: boolean;
  intervalMinutes: 45 | 60 | 90 | 120 | 180;
  startHour: number; // 0..23
  endHour: number;   // 1..24
  anytime: boolean;  // true = 24/7, false = startHour..endHour
}

const WATER_REMINDER_KEY = 'quantra_water_reminders_v1';
const WATER_NEXT_AT_KEY = 'quantra_water_next_at_v1';
const WATER_CHANNEL_ID = 'quantra_hydration';
const WATER_NOTIF_IDS = Array.from({ length: 24 }, (_, i) => 3001 + i);

const DEFAULT_WATER_SETTINGS: WaterReminderSettings = {
  enabled: false,
  intervalMinutes: 60,
  startHour: 7,
  endHour: 22,
  anytime: true,
};

let activeWebTimer: number | null = null;
let channelInitialized = false;

async function ensureHydrationChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || channelInitialized) return;
  try {
    await LocalNotifications.createChannel({
      id: WATER_CHANNEL_ID,
      name: 'Hydration Reminders',
      description: 'Periodic water intake reminders to hit your daily hydration target',
      importance: 4, // HIGH
      visibility: 1, // PUBLIC
      vibration: true,
    });
    channelInitialized = true;
  } catch {
    // Older Android / webview fallback
  }
}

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
          : 7,
      endHour:
        typeof parsed.endHour === 'number' && parsed.endHour >= 1 && parsed.endHour <= 24
          ? parsed.endHour
          : 22,
      anytime: typeof parsed.anytime === 'boolean' ? parsed.anytime : true,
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

export function getNextWaterReminderTimestamp(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WATER_NEXT_AT_KEY);
    if (!raw) return null;
    const ts = Number(raw);
    return Number.isFinite(ts) && ts > Date.now() ? ts : null;
  } catch {
    return null;
  }
}

function saveNextWaterReminderTimestamp(ts: number | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (ts === null) {
      window.localStorage.removeItem(WATER_NEXT_AT_KEY);
    } else {
      window.localStorage.setItem(WATER_NEXT_AT_KEY, String(ts));
    }
  } catch {
    // Ignore
  }
}

export async function cancelWaterReminders(): Promise<void> {
  if (activeWebTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(activeWebTimer);
    window.clearInterval(activeWebTimer);
    activeWebTimer = null;
  }
  saveNextWaterReminderTimestamp(null);
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({
        notifications: [...WATER_NOTIF_IDS, 3099].map((id) => ({ id })),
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

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureHydrationChannel();
      const perm = await LocalNotifications.checkPermissions();
      const granted =
        perm.display === 'granted' ||
        (await LocalNotifications.requestPermissions()).display === 'granted';
      if (granted) {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 3099,
              channelId: WATER_CHANNEL_ID,
              title: '💧 Quantra Hydration Reminder',
              body,
              schedule: {
                at: new Date(Date.now() + 300),
                allowWhileIdle: true,
              },
            },
          ],
        });
      }
    } catch {
      // Ignore native notification errors
    }
  } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification('Quantra Hydration Reminder', { body });
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
}

function isWithinActiveWindow(date: Date, settings: WaterReminderSettings): boolean {
  if (settings.anytime) return true;
  const hour = date.getHours();
  return hour >= settings.startHour && hour < settings.endHour;
}

export async function scheduleWaterReminders(
  settings: WaterReminderSettings,
  getWaterState: () => { logged: number; target: number },
  onInAppToast?: (msg: string) => void,
  options?: { preserveExistingSchedule?: boolean }
): Promise<{ permissionGranted: boolean; nextAt: number | null }> {
  saveWaterReminderSettings(settings);

  if (!settings.enabled) {
    await cancelWaterReminders();
    return { permissionGranted: true, nextAt: null };
  }

  const existingNextAt = options?.preserveExistingSchedule ? getNextWaterReminderTimestamp() : null;

  await cancelWaterReminders();

  let permissionGranted = true;
  const stepMs = settings.intervalMinutes * 60 * 1000;
  const baseTime = existingNextAt && existingNextAt > Date.now() ? existingNextAt : Date.now() + stepMs;
  let firstScheduledAt: number | null = null;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureHydrationChannel();
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') {
        const req = await LocalNotifications.requestPermissions();
        permissionGranted = req.display === 'granted';
      }
      if (permissionGranted) {
        const notifications = [];
        // Schedule up to 24 upcoming reminders (covers 18+ hours at 45m intervals)
        for (let i = 0; i < 24; i++) {
          const triggerTime = new Date(baseTime + i * stepMs);
          if (isWithinActiveWindow(triggerTime, settings)) {
            if (firstScheduledAt === null) firstScheduledAt = triggerTime.getTime();
            const { logged, target } = getWaterState();
            const remaining = Math.max(0, target - logged);
            notifications.push({
              id: 3001 + i,
              channelId: WATER_CHANNEL_ID,
              title: '💧 Hydration Reminder',
              body:
                remaining > 0
                  ? `Drink 250ml water — ${remaining.toFixed(2)}L left to reach your ${target}L goal.`
                  : 'Keep up your hydration streak!',
              schedule: {
                at: triggerTime,
                allowWhileIdle: true,
              },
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

  if (firstScheduledAt === null) {
    firstScheduledAt = baseTime;
  }
  saveNextWaterReminderTimestamp(firstScheduledAt);

  // Active in-app fallback timer (aligns to baseTime so navigating never resets the countdown)
  if (typeof window !== 'undefined') {
    const initialDelay = Math.max(1000, firstScheduledAt - Date.now());
    const fireAndReschedule = () => {
      const nowDate = new Date();
      if (isWithinActiveWindow(nowDate, settings)) {
        const { logged, target } = getWaterState();
        if (!(target > 0 && logged >= target)) {
          const remaining = Math.max(0, target - logged);
          void triggerWaterReminderNotification(remaining, onInAppToast);
        }
      }
      saveNextWaterReminderTimestamp(Date.now() + stepMs);
    };

    activeWebTimer = window.setTimeout(() => {
      fireAndReschedule();
      activeWebTimer = window.setInterval(fireAndReschedule, stepMs);
    }, initialDelay);
  }

  return { permissionGranted, nextAt: firstScheduledAt };
}
