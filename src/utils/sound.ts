import { AudioSettings } from '../types/game';

export type SoundEffect =
  | 'tap'
  | 'digit'
  | 'correct'
  | 'incorrect'
  | 'carry'
  | 'streak'
  | 'xp'
  | 'levelUp'
  | 'achievement'
  | 'challenge'
  | 'record'
  | 'countdown'
  | 'raceStart'
  | 'raceEnd'
  | 'dailyClaim';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: AudioSettings = {
    sfxEnabled: true,
    sfxVolume: 0.75,
    musicEnabled: false,
    musicVolume: 0.35,
    hapticsEnabled: true,
  };
  private musicTimer: number | null = null;
  private musicStep = 0;
  private lastPlayedAt: Partial<Record<SoundEffect, number>> = {};
  private visibilityBound = false;

  private unlockHandler: (() => void) | null = null;
  private resumePromise: Promise<void> | null = null;

  constructor() {
    if (typeof document !== 'undefined' && !this.visibilityBound) {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.stopAmbientLoop();
        } else if (this.settings.musicEnabled) {
          this.ensureRunningAndMaybeStartMusic(false);
        }
      });
    }
    this.bindFirstGestureUnlock();
  }

  private bindFirstGestureUnlock() {
    if (typeof window === 'undefined' || this.unlockHandler) return;
    const unlock = () => {
      if (this.ctx?.state === 'running') {
        this.detachUnlockListeners();
        if (
          this.settings.musicEnabled &&
          this.musicTimer === null &&
          typeof document !== 'undefined' &&
          !document.hidden
        ) {
          this.startAmbientLoop(true);
        }
        return;
      }
      if (this.settings.sfxEnabled || this.settings.musicEnabled) {
        this.ensureRunningAndMaybeStartMusic(true);
      }
    };
    this.unlockHandler = unlock;
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private detachUnlockListeners() {
    if (typeof window === 'undefined' || !this.unlockHandler) return;
    window.removeEventListener('pointerdown', this.unlockHandler);
    window.removeEventListener('keydown', this.unlockHandler);
    this.unlockHandler = null;
  }

  private isPageHidden(): boolean {
    return typeof document !== 'undefined' && document.hidden;
  }

  private resumeContext(ctx: AudioContext): Promise<void> {
    if (ctx.state === 'running') return Promise.resolve();
    if (!this.resumePromise) {
      let pending: Promise<void>;
      try {
        pending = Promise.resolve(ctx.resume());
      } catch {
        return Promise.resolve();
      }
      this.resumePromise = pending
        .catch(() => {})
        .finally(() => {
          this.resumePromise = null;
        });
    }
    return this.resumePromise;
  }

  private ensureRunningAndMaybeStartMusic(playImmediately: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const finalize = () => {
      if (this.ctx !== ctx) return;
      if (ctx.state === 'running') {
        this.detachUnlockListeners();
        if (
          this.settings.musicEnabled &&
          this.musicTimer === null &&
          !this.isPageHidden()
        ) {
          this.startAmbientLoop(playImmediately);
        }
      } else if (this.settings.sfxEnabled || this.settings.musicEnabled) {
        this.bindFirstGestureUnlock();
      }
    };

    if (ctx.state === 'running') {
      finalize();
    } else {
      void this.resumeContext(ctx).then(finalize);
    }
  }

  public configure(settings: AudioSettings) {
    const prevMusic = this.settings.musicEnabled;
    this.settings = { ...settings };
    if (settings.musicEnabled) {
      if ((!prevMusic || this.musicTimer === null) && !this.isPageHidden()) {
        this.ensureRunningAndMaybeStartMusic(true);
      }
    } else if (prevMusic || this.musicTimer !== null) {
      this.stopAmbientLoop();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state !== 'running') {
      void this.resumeContext(this.ctx);
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    options: {
      type?: OscillatorType;
      gain?: number;
      delay?: number;
      slideTo?: number;
      isMusic?: boolean;
    } = {}
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (options.isMusic && ctx.state !== 'running') return;

    const vol = options.isMusic
      ? this.settings.musicVolume * 0.12
      : this.settings.sfxVolume * 0.25;
    if (vol <= 0.001) return;

    const now = ctx.currentTime + (options.delay ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (options.slideTo) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, options.slideTo),
        now + duration
      );
    }

    const peak = Math.min(0.65, (options.gain ?? 0.5) * vol);
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(peak, now + 0.012);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.025);
  }

  public vibrate(pattern: number | number[]) {
    if (!this.settings.hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported environments
    }
  }

  public play(effect: SoundEffect, extra?: number) {
    if (this.settings.musicEnabled && this.musicTimer === null && !this.isPageHidden()) {
      this.ensureRunningAndMaybeStartMusic(false);
    }
    if (!this.settings.sfxEnabled) return;

    // Prevent accidental duplicate playback within 24ms for identical effects
    const nowMs = performance.now();
    const prevMs = this.lastPlayedAt[effect] ?? 0;
    if (nowMs - prevMs < 24 && effect !== 'digit') return;
    this.lastPlayedAt[effect] = nowMs;

    switch (effect) {
      case 'tap':
        this.tone(410, 0.04, { type: 'triangle', gain: 0.22, slideTo: 320 });
        break;

      case 'digit': {
        // Gentle pentatonic pitch contour mapped to digit 0-9
        const scale = [392, 440, 493.88, 523.25, 587.33, 659.25, 698.46, 783.99, 880, 523.25];
        const idx = typeof extra === 'number' ? Math.abs(extra) % 10 : 4;
        this.tone(scale[idx], 0.065, { type: 'sine', gain: 0.28 });
        break;
      }

      case 'carry':
        this.tone(523.25, 0.085, { type: 'triangle', gain: 0.32 });
        this.tone(659.25, 0.13, { type: 'sine', gain: 0.34, delay: 0.055 });
        break;

      case 'correct':
        this.tone(523.25, 0.1, { type: 'sine', gain: 0.44 });
        this.tone(659.25, 0.16, { type: 'sine', gain: 0.42, delay: 0.065 });
        this.vibrate(12);
        break;

      case 'incorrect':
        this.tone(210, 0.1, { type: 'triangle', gain: 0.38, slideTo: 165 });
        this.tone(165, 0.13, { type: 'triangle', gain: 0.34, delay: 0.085, slideTo: 132 });
        this.vibrate([20, 26, 20]);
        break;

      case 'streak':
        this.tone(523.25, 0.11, { type: 'sine', gain: 0.42 });
        this.tone(659.25, 0.11, { type: 'sine', gain: 0.42, delay: 0.055 });
        this.tone(783.99, 0.16, { type: 'sine', gain: 0.44, delay: 0.11 });
        this.tone(1046.5, 0.22, { type: 'triangle', gain: 0.36, delay: 0.165 });
        break;

      case 'xp':
        this.tone(784, 0.075, { type: 'sine', gain: 0.26, slideTo: 988 });
        break;

      case 'levelUp':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone(f, 0.2 + i * 0.035, { type: 'triangle', gain: 0.44, delay: i * 0.075 })
        );
        this.vibrate([18, 28, 26]);
        break;

      case 'achievement':
        this.tone(659.25, 0.13, { type: 'sine', gain: 0.42 });
        this.tone(783.99, 0.13, { type: 'sine', gain: 0.42, delay: 0.075 });
        this.tone(1046.5, 0.28, { type: 'triangle', gain: 0.46, delay: 0.15 });
        break;

      case 'challenge':
        this.tone(587.33, 0.13, { type: 'triangle', gain: 0.4 });
        this.tone(739.99, 0.13, { type: 'triangle', gain: 0.4, delay: 0.075 });
        this.tone(880, 0.26, { type: 'sine', gain: 0.46, delay: 0.15 });
        break;

      case 'record':
        [659.25, 880, 1174.66, 1318.5].forEach((f, i) =>
          this.tone(f, 0.2, { type: 'sine', gain: 0.4, delay: i * 0.06 })
        );
        break;

      case 'countdown':
        this.tone(440, 0.085, { type: 'triangle', gain: 0.4 });
        break;

      case 'raceStart':
        this.tone(523.25, 0.095, { type: 'triangle', gain: 0.42 });
        this.tone(783.99, 0.22, { type: 'triangle', gain: 0.48, delay: 0.065 });
        this.vibrate(24);
        break;

      case 'raceEnd':
        this.tone(659.25, 0.15, { type: 'sine', gain: 0.44 });
        this.tone(523.25, 0.26, { type: 'sine', gain: 0.42, delay: 0.11 });
        this.vibrate([18, 36, 18]);
        break;

      case 'dailyClaim':
        [440, 554.37, 659.25, 880].forEach((f, i) =>
          this.tone(f, 0.25, { type: 'sine', gain: 0.38, delay: i * 0.05 })
        );
        break;
    }
  }

  public startAmbientLoop(playImmediately = false) {
    if (typeof window === 'undefined' || this.musicTimer !== null) return;
    if (!this.settings.musicEnabled || this.isPageHidden()) return;
    if (this.ctx?.state !== 'running') return;

    const chords = [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ];

    const playNextChord = () => {
      if (!this.settings.musicEnabled || this.isPageHidden()) {
        this.stopAmbientLoop();
        return;
      }
      if (this.ctx?.state !== 'running') {
        this.stopAmbientLoop();
        this.bindFirstGestureUnlock();
        return;
      }
      const chord = chords[this.musicStep % chords.length];
      this.musicStep++;
      chord.forEach((freq, idx) => {
        this.tone(freq, 2.5, {
          type: 'sine',
          gain: 0.32,
          delay: idx * 0.14,
          isMusic: true,
        });
      });
    };

    if (playImmediately) {
      playNextChord();
    }
    this.musicTimer = window.setInterval(playNextChord, 3000);
  }

  public stopAmbientLoop() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const sound = new SoundEngine();
