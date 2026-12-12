export type BuiltInSoundEffectId =
  | 'digital_beep'
  | 'boxing_bell'
  | 'soft_chime'
  | 'water_drop'
  | 'crystal_ping'
  | 'pulse_alert'
  | 'silent';

export type SoundEffectId = BuiltInSoundEffectId | `custom:${string}`;

export interface CustomSoundItem {
  id: string;
  name: string;
  dataUrl: string;
}

export interface SoundPreferences {
  timerSound: SoundEffectId;
  notificationSound: SoundEffectId;
  volume: number; // 0.0 to 1.0
}

const CUSTOM_SOUNDS_KEY = 'quantra_custom_sounds_v1';

export function getCustomSounds(): CustomSoundItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_SOUNDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addCustomSound(name: string, dataUrl: string): CustomSoundItem {
  const item: CustomSoundItem = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.replace(/\.[^/.]+$/, '').slice(0, 40) || 'Custom Sound',
    dataUrl,
  };
  if (typeof window !== 'undefined') {
    const next = [...getCustomSounds(), item];
    window.localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(next));
  }
  return item;
}

export function deleteCustomSound(id: string): void {
  if (typeof window === 'undefined') return;
  const next = getCustomSounds().filter((s) => s.id !== id);
  window.localStorage.setItem(CUSTOM_SOUNDS_KEY, JSON.stringify(next));
  // Reset any preference pointing to the deleted sound
  const prefs = getSoundPreferences();
  let changed = false;
  if (prefs.timerSound === `custom:${id}`) {
    prefs.timerSound = 'digital_beep';
    changed = true;
  }
  if (prefs.notificationSound === `custom:${id}`) {
    prefs.notificationSound = 'water_drop';
    changed = true;
  }
  if (changed) saveSoundPreferences(prefs);
}

export const TIMER_SOUND_OPTIONS: Array<{ id: SoundEffectId; label: string }> = [
  { id: 'digital_beep', label: 'Digital Beep (Default)' },
  { id: 'boxing_bell', label: 'Boxing Bell' },
  { id: 'soft_chime', label: 'Soft Chime' },
  { id: 'pulse_alert', label: 'Pulse Alert' },
  { id: 'silent', label: 'Silent (Vibrate Only)' },
];

export const NOTIFICATION_SOUND_OPTIONS: Array<{ id: SoundEffectId; label: string }> = [
  { id: 'water_drop', label: 'Water Drop (Default)' },
  { id: 'soft_chime', label: 'Soft Chime' },
  { id: 'crystal_ping', label: 'Crystal Ping' },
  { id: 'digital_beep', label: 'Digital Beep' },
  { id: 'silent', label: 'Silent (Vibrate Only)' },
];

const SOUND_PREFS_KEY = 'quantra_sound_prefs_v1';

const DEFAULT_PREFS: SoundPreferences = {
  timerSound: 'digital_beep',
  notificationSound: 'water_drop',
  volume: 0.7,
};

export function getSoundPreferences(): SoundPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(SOUND_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<SoundPreferences>;
    return {
      timerSound: parsed.timerSound || DEFAULT_PREFS.timerSound,
      notificationSound: parsed.notificationSound || DEFAULT_PREFS.notificationSound,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_PREFS.volume,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveSoundPreferences(prefs: SoundPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    const clamped: SoundPreferences = {
      ...prefs,
      volume: Math.max(0, Math.min(1, prefs.volume)),
    };
    window.localStorage.setItem(SOUND_PREFS_KEY, JSON.stringify(clamped));
  } catch {
    // Ignore storage quota errors
  }
}

function playToneSequence(
  soundId: SoundEffectId,
  volume: number
): void {
  if (typeof window === 'undefined') return;

  if (soundId === 'silent' || volume <= 0.01) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180]);
    }
    return;
  }

  if (soundId.startsWith('custom:')) {
    const customId = soundId.slice('custom:'.length);
    const custom = getCustomSounds().find((s) => s.id === customId);
    if (custom?.dataUrl) {
      try {
        const audio = new Audio(custom.dataUrl);
        audio.volume = Math.max(0, Math.min(1, volume));
        void audio.play().catch(() => {});
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate([150, 80, 150]);
        }
        return;
      } catch {
        // Fall through to digital_beep if custom playback fails
      }
    }
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const peakGain = Math.max(0.02, Math.min(0.6, volume * 0.45));

    if (soundId === 'water_drop') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1240, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (soundId === 'boxing_bell') {
      [1318.5, 2637, 3951].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(peakGain / (idx + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.68);
      });
    } else if (soundId === 'soft_chime') {
      [
        { start: 0, freq: 523.25, dur: 0.25 },
        { start: 0.12, freq: 659.25, dur: 0.28 },
        { start: 0.24, freq: 783.99, dur: 0.4 },
      ].forEach(({ start, freq, dur }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(peakGain * 0.85, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      });
    } else if (soundId === 'crystal_ping') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1567.98, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    } else if (soundId === 'pulse_alert') {
      [0, 0.15, 0.3, 0.45].forEach((offset) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1100, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(peakGain * 0.6, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.12);
      });
    } else {
      // digital_beep
      [
        { startOffset: 0, freq: 880, duration: 0.14 },
        { startOffset: 0.2, freq: 880, duration: 0.14 },
        { startOffset: 0.4, freq: 1046.5, duration: 0.24 },
      ].forEach(({ startOffset, freq, duration }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + duration + 0.02);
      });
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([150, 80, 150]);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio errors on restricted environments
  }
}

export function previewSound(soundId: SoundEffectId, volume: number): void {
  playToneSequence(soundId, volume);
}

/**
 * Plays the user's configured Timer-end sound at the configured volume.
 */
export function playTimerEndBeep(): void {
  const prefs = getSoundPreferences();
  playToneSequence(prefs.timerSound, prefs.volume);
}

/**
 * Plays the user's configured Notification / Water Reminder sound at the configured volume.
 */
export function playNotificationSound(): void {
  const prefs = getSoundPreferences();
  playToneSequence(prefs.notificationSound, prefs.volume);
}
