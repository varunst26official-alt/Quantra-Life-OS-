/**
 * Synthesizes a clean multi-pulse timer-end beep using the Web Audio API.
 * Works offline in browsers and Capacitor Android WebView without external audio assets.
 */
export function playTimerEndBeep(): void {
  if (typeof window === 'undefined') return;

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
    const pulses = [
      { startOffset: 0, freq: 880, duration: 0.14 },
      { startOffset: 0.2, freq: 880, duration: 0.14 },
      { startOffset: 0.4, freq: 1046.5, duration: 0.24 },
    ];

    pulses.forEach(({ startOffset, freq, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.28, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    });

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180]);
    }

    // Close AudioContext after playback completes to avoid leaking hardware contexts
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1000);
  } catch {
    // Ignore audio errors on restricted environments
  }
}
