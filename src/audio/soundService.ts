import type { PlayerSettings } from '../types/profile';

export type SoundEffectId =
  | 'tap'
  | 'select'
  | 'deselect'
  | 'pour'
  | 'ball_move'
  | 'container_complete'
  | 'invalid'
  | 'undo'
  | 'hint'
  | 'extra_container'
  | 'victory'
  | 'reward';

export type AudioSettingsSnapshot = Pick<
  PlayerSettings,
  'masterMuted' | 'soundEnabled' | 'musicEnabled' | 'hapticsEnabled'
>;

export interface AudioParamLike {
  setValueAtTime(value: number, startTime: number): void;
  linearRampToValueAtTime(value: number, endTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike | void;
  disconnect?(): void;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q?: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: AudioContextState | string;
  readonly currentTime: number;
  readonly sampleRate?: number;
  readonly destination: AudioNodeLike;
  resume(): Promise<void>;
  suspend?(): Promise<void> | void;
  createOscillator(): OscillatorNodeLike;
  createGain(): GainNodeLike;
  createBiquadFilter?(): BiquadFilterNodeLike;
  createBuffer?(
    numberOfChannels: number,
    length: number,
    sampleRate: number,
  ): AudioBufferLike;
  createBufferSource?(): AudioBufferSourceNodeLike;
}

export interface SoundServiceDependencies {
  createAudioContext?: () => AudioContextLike | null;
  vibrate?: (pattern: number | number[]) => boolean | void;
  isVibrationSupported?: () => boolean;
  setTimer?: (fn: () => void, ms: number) => number;
  clearTimer?: (id: number) => void;
}

export interface SoundService {
  getSettings(): AudioSettingsSnapshot;
  isSfxAllowed(): boolean;
  isMusicAllowed(): boolean;
  isHapticsAllowed(): boolean;
  isHapticsSupported(): boolean;
  isMusicPlaying(): boolean;
  configure(
    settings: Partial<AudioSettingsSnapshot>,
    options?: { isPaused?: boolean; pageVisible?: boolean; windowFocused?: boolean },
  ): void;
  unlockFromGesture(): boolean;
  play(effect: SoundEffectId): boolean;
  pulseHaptic(kind: 'light' | 'medium' | 'error' | 'success'): boolean;
  stopMusic(): void;
}

const DEFAULT_AUDIO_SETTINGS: AudioSettingsSnapshot = {
  masterMuted: false,
  soundEnabled: true,
  musicEnabled: true,
  hapticsEnabled: true,
};

const AMBIENT_CHORD_NOTES = [
  [261.63, 329.63, 392.0], // C4 E4 G4
  [220.0, 261.63, 329.63], // A3 C4 E4
  [174.61, 220.0, 261.63], // F3 A3 C4
  [196.0, 246.94, 293.66], // G3 B3 D4
];

function getDefaultAudioContext(): AudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof Ctor !== 'function') return null;
  try {
    return new Ctor() as unknown as AudioContextLike;
  } catch {
    return null;
  }
}

function defaultVibrate(pattern: number | number[]): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      return navigator.vibrate(pattern) !== false;
    } catch {
      return false;
    }
  }
  return false;
}

export function createSoundService(
  deps: SoundServiceDependencies = {},
): SoundService {
  const createCtx = deps.createAudioContext ?? getDefaultAudioContext;
  const vibrateFn = deps.vibrate ?? defaultVibrate;
  const isVibrationSupportedFn =
    deps.isVibrationSupported ??
    (() =>
      deps.vibrate !== undefined ||
      (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'));
  const setTimerFn =
    deps.setTimer ??
    ((fn: () => void, ms: number) =>
      typeof window !== 'undefined' ? window.setTimeout(fn, ms) : 0);
  const clearTimerFn =
    deps.clearTimer ??
    ((id: number) => {
      if (typeof window !== 'undefined') window.clearTimeout(id);
    });

  let settings: AudioSettingsSnapshot = { ...DEFAULT_AUDIO_SETTINGS };
  let isPaused = false;
  let pageVisible = true;
  let windowFocused = true;
  let hasUserUnlocked = false;
  let ctx: AudioContextLike | null = null;
  let musicTimerId: number | null = null;
  let musicStep = 0;

  function ensureContext(): AudioContextLike | null {
    if (!ctx) {
      ctx = createCtx();
    }
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function suspendContextIfBackgrounded(): void {
    if (!ctx || typeof ctx.suspend !== 'function') return;
    if ((!pageVisible || !windowFocused) && ctx.state === 'running') {
      try {
        const result = ctx.suspend();
        if (result && typeof (result as Promise<void>).catch === 'function') {
          void (result as Promise<void>).catch(() => {});
        }
      } catch {
        // Ignore suspend errors cleanly
      }
    }
  }

  function isSfxAllowed(): boolean {
    return !settings.masterMuted && settings.soundEnabled;
  }

  function isMusicAllowed(): boolean {
    return (
      !settings.masterMuted &&
      settings.musicEnabled &&
      !isPaused &&
      pageVisible &&
      windowFocused
    );
  }

  function scheduleTone(
    audioCtx: AudioContextLike,
    options: {
      startOffset?: number;
      duration: number;
      freqStart: number;
      freqEnd?: number;
      type?: OscillatorType;
      gainPeak: number;
      attack?: number;
    },
  ): void {
    const start = audioCtx.currentTime + (options.startOffset ?? 0);
    const attack = Math.min(options.attack ?? 0.01, options.duration * 0.4);
    const end = start + options.duration;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(40, options.freqStart), start);
    if (options.freqEnd && options.freqEnd !== options.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, options.freqEnd),
        end,
      );
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(options.gainPeak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(start);
    osc.stop(end + 0.02);
  }

  function scheduleLiquidNoise(
    audioCtx: AudioContextLike,
    duration: number,
    gainPeak: number,
  ): void {
    if (
      typeof audioCtx.createBuffer !== 'function' ||
      typeof audioCtx.createBufferSource !== 'function'
    ) {
      return;
    }
    const sampleRate = audioCtx.sampleRate ?? 44100;
    const frameCount = Math.max(256, Math.floor(sampleRate * duration));
    const buffer = audioCtx.createBuffer(1, frameCount, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      channel[i] = (Math.random() * 2 - 1) * 0.65;
    }

    const source = audioCtx.createBufferSource();
    source.buffer = buffer;

    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (typeof audioCtx.createBiquadFilter === 'function') {
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(1750, now + duration);
      if (filter.Q) {
        filter.Q.setValueAtTime(2.6, now);
      }
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.connect(gain);
    }

    gain.connect(audioCtx.destination);
    source.start(now);
    source.stop(now + duration + 0.02);
  }

  function stopMusic(): void {
    if (musicTimerId !== null) {
      clearTimerFn(musicTimerId);
      musicTimerId = null;
    }
  }

  function scheduleNextAmbientPhrase(): void {
    stopMusic();
    if (!hasUserUnlocked || !isMusicAllowed()) {
      return;
    }

    const audioCtx = ensureContext();
    if (!audioCtx) {
      return;
    }

    const chord = AMBIENT_CHORD_NOTES[musicStep % AMBIENT_CHORD_NOTES.length];
    musicStep += 1;

    chord.forEach((freq, idx) => {
      scheduleTone(audioCtx, {
        startOffset: idx * 0.22,
        duration: 1.65,
        freqStart: freq,
        type: 'sine',
        gainPeak: 0.018,
        attack: 0.25,
      });
    });

    musicTimerId = setTimerFn(() => {
      musicTimerId = null;
      scheduleNextAmbientPhrase();
    }, 2400);
  }

  function syncMusicLoop(): void {
    if (!pageVisible || !windowFocused) {
      stopMusic();
      suspendContextIfBackgrounded();
      return;
    }

    if (hasUserUnlocked && isMusicAllowed()) {
      if (musicTimerId === null) {
        scheduleNextAmbientPhrase();
      }
    } else {
      stopMusic();
    }
  }

  function unlockFromGesture(): boolean {
    hasUserUnlocked = true;
    const audioCtx = ensureContext();
    syncMusicLoop();
    return audioCtx !== null;
  }

  function configure(
    nextSettings: Partial<AudioSettingsSnapshot>,
    options?: { isPaused?: boolean; pageVisible?: boolean; windowFocused?: boolean },
  ): void {
    settings = { ...settings, ...nextSettings };
    if (typeof options?.isPaused === 'boolean') {
      isPaused = options.isPaused;
    }
    if (typeof options?.pageVisible === 'boolean') {
      pageVisible = options.pageVisible;
    }
    if (typeof options?.windowFocused === 'boolean') {
      windowFocused = options.windowFocused;
    }
    syncMusicLoop();
  }

  function play(effect: SoundEffectId): boolean {
    hasUserUnlocked = true;
    if (!isSfxAllowed()) {
      return false;
    }

    const audioCtx = ensureContext();
    if (!audioCtx) {
      return false;
    }

    syncMusicLoop();

    switch (effect) {
      case 'tap':
        scheduleTone(audioCtx, {
          duration: 0.055,
          freqStart: 540,
          freqEnd: 410,
          type: 'triangle',
          gainPeak: 0.045,
          attack: 0.005,
        });
        break;

      case 'select':
        scheduleTone(audioCtx, {
          duration: 0.09,
          freqStart: 440,
          freqEnd: 587,
          type: 'sine',
          gainPeak: 0.065,
          attack: 0.008,
        });
        break;

      case 'deselect':
        scheduleTone(audioCtx, {
          duration: 0.075,
          freqStart: 415,
          freqEnd: 310,
          type: 'sine',
          gainPeak: 0.045,
          attack: 0.006,
        });
        break;

      case 'pour':
        scheduleLiquidNoise(audioCtx, 0.21, 0.042);
        scheduleTone(audioCtx, {
          duration: 0.19,
          freqStart: 320,
          freqEnd: 610,
          type: 'sine',
          gainPeak: 0.058,
          attack: 0.02,
        });
        scheduleTone(audioCtx, {
          startOffset: 0.09,
          duration: 0.12,
          freqStart: 640,
          freqEnd: 790,
          type: 'sine',
          gainPeak: 0.036,
          attack: 0.015,
        });
        break;

      case 'ball_move':
        scheduleTone(audioCtx, {
          duration: 0.085,
          freqStart: 520,
          freqEnd: 270,
          type: 'triangle',
          gainPeak: 0.075,
          attack: 0.004,
        });
        scheduleTone(audioCtx, {
          startOffset: 0.045,
          duration: 0.075,
          freqStart: 780,
          freqEnd: 660,
          type: 'sine',
          gainPeak: 0.035,
          attack: 0.005,
        });
        break;

      case 'container_complete':
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          scheduleTone(audioCtx, {
            startOffset: idx * 0.055,
            duration: 0.18,
            freqStart: freq,
            type: 'sine',
            gainPeak: 0.055,
            attack: 0.01,
          });
        });
        break;

      case 'invalid':
        scheduleTone(audioCtx, {
          duration: 0.11,
          freqStart: 175,
          freqEnd: 120,
          type: 'triangle',
          gainPeak: 0.065,
          attack: 0.008,
        });
        break;

      case 'undo':
        scheduleTone(audioCtx, {
          duration: 0.1,
          freqStart: 590,
          freqEnd: 370,
          type: 'sine',
          gainPeak: 0.055,
          attack: 0.008,
        });
        break;

      case 'hint':
        scheduleTone(audioCtx, {
          duration: 0.17,
          freqStart: 880,
          type: 'sine',
          gainPeak: 0.05,
          attack: 0.01,
        });
        scheduleTone(audioCtx, {
          startOffset: 0.05,
          duration: 0.2,
          freqStart: 1318.5,
          type: 'sine',
          gainPeak: 0.04,
          attack: 0.01,
        });
        break;

      case 'extra_container':
        [440, 554.37, 659.25].forEach((freq, idx) => {
          scheduleTone(audioCtx, {
            startOffset: idx * 0.05,
            duration: 0.22,
            freqStart: freq,
            type: 'triangle',
            gainPeak: 0.052,
            attack: 0.012,
          });
        });
        break;

      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          scheduleTone(audioCtx, {
            startOffset: idx * 0.075,
            duration: idx === 3 ? 0.42 : 0.22,
            freqStart: freq,
            type: 'sine',
            gainPeak: 0.072,
            attack: 0.012,
          });
        });
        break;

      case 'reward':
        scheduleTone(audioCtx, {
          duration: 0.14,
          freqStart: 880,
          freqEnd: 1174.66,
          type: 'sine',
          gainPeak: 0.06,
          attack: 0.008,
        });
        scheduleTone(audioCtx, {
          startOffset: 0.075,
          duration: 0.24,
          freqStart: 1318.51,
          type: 'sine',
          gainPeak: 0.055,
          attack: 0.01,
        });
        break;
    }

    return true;
  }

  function isHapticsAllowed(): boolean {
    return settings.hapticsEnabled;
  }

  function isHapticsSupported(): boolean {
    return isVibrationSupportedFn();
  }

  function pulseHaptic(kind: 'light' | 'medium' | 'error' | 'success'): boolean {
    if (!settings.hapticsEnabled || !isVibrationSupportedFn()) {
      return false;
    }
    let pattern: number | number[];
    switch (kind) {
      case 'light':
        pattern = 22;
        break;
      case 'medium':
        pattern = 35;
        break;
      case 'error':
        pattern = [30, 40, 30];
        break;
      case 'success':
        pattern = [25, 35, 45];
        break;
    }
    try {
      return vibrateFn(pattern) !== false;
    } catch {
      return false;
    }
  }

  return {
    getSettings: () => ({ ...settings }),
    isSfxAllowed,
    isMusicAllowed,
    isHapticsAllowed,
    isHapticsSupported,
    isMusicPlaying: () => musicTimerId !== null,
    configure,
    unlockFromGesture,
    play,
    pulseHaptic,
    stopMusic,
  };
}

export const soundService: SoundService = createSoundService();
