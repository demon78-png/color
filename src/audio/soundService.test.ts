import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSoundService,
  type AudioContextLike,
  type AudioNodeLike,
  type AudioParamLike,
} from './soundService';

function createFakeAudioContext() {
  let startedOscillators = 0;
  let resumeCalls = 0;
  let suspendCalls = 0;
  let state: AudioContextState = 'suspended';

  const makeParam = (): AudioParamLike => ({
    setValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
  });

  const destination: AudioNodeLike = { connect: () => {} };

  const context: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 0,
    sampleRate: 44100,
    destination,
    resume: async () => {
      resumeCalls += 1;
      state = 'running';
    },
    suspend: async () => {
      suspendCalls += 1;
      state = 'suspended';
    },
    createOscillator: () => ({
      type: 'sine',
      frequency: makeParam(),
      connect: () => {},
      start: () => {
        startedOscillators += 1;
      },
      stop: () => {},
    }),
    createGain: () => ({
      gain: makeParam(),
      connect: () => {},
    }),
  };

  return {
    context,
    getStartedOscillators: () => startedOscillators,
    getResumeCalls: () => resumeCalls,
    getSuspendCalls: () => suspendCalls,
  };
}

test('plays sound cues when enabled and respects soundEnabled + masterMuted overrides', () => {
  const fake = createFakeAudioContext();
  const haptics: Array<number | number[]> = [];
  const service = createSoundService({
    createAudioContext: () => fake.context,
    vibrate: (pattern) => haptics.push(pattern),
    setTimer: () => 42,
    clearTimer: () => {},
  });

  service.configure({
    masterMuted: false,
    soundEnabled: true,
    musicEnabled: false,
    hapticsEnabled: true,
  });

  assert.equal(service.play('pour'), true);
  assert.equal(fake.getResumeCalls(), 1);
  assert.ok(fake.getStartedOscillators() >= 2);
  assert.equal(service.pulseHaptic('light'), true);
  assert.deepEqual(haptics, [8]);

  const countBeforeMute = fake.getStartedOscillators();
  service.configure({ soundEnabled: false });
  assert.equal(service.play('ball_move'), false);
  assert.equal(fake.getStartedOscillators(), countBeforeMute);

  // Master mute overrides everything including SFX, music, and haptics
  service.configure({
    masterMuted: true,
    soundEnabled: true,
    musicEnabled: true,
    hapticsEnabled: true,
  });
  assert.equal(service.isSfxAllowed(), false);
  assert.equal(service.isMusicAllowed(), false);
  assert.equal(service.play('victory'), false);
  assert.equal(service.pulseHaptic('success'), false);
  assert.equal(fake.getStartedOscillators(), countBeforeMute);
  assert.deepEqual(haptics, [8]);
});

test('manages ambient music lifecycle safely across unlock, pause, visibility, and mute', () => {
  const fake = createFakeAudioContext();
  let clearedTimers = 0;
  let nextId = 1;
  const service = createSoundService({
    createAudioContext: () => fake.context,
    setTimer: () => nextId++,
    clearTimer: () => {
      clearedTimers += 1;
    },
  });

  service.configure({
    masterMuted: false,
    soundEnabled: true,
    musicEnabled: true,
  });
  // Never auto-starts before a user gesture
  assert.equal(service.isMusicPlaying(), false);

  // Unlocks on gesture and starts ambient loop
  assert.equal(service.unlockFromGesture(), true);
  assert.equal(service.isMusicPlaying(), true);

  // Pausing stops music
  service.configure({}, { isPaused: true });
  assert.equal(service.isMusicAllowed(), false);
  assert.equal(service.isMusicPlaying(), false);
  assert.ok(clearedTimers >= 1);

  // Resuming restarts music
  service.configure({}, { isPaused: false });
  assert.equal(service.isMusicPlaying(), true);

  // Disabling music or master muting stops loop cleanly
  service.configure({ musicEnabled: false });
  assert.equal(service.isMusicPlaying(), false);
});

test('suspends running AudioContext on page hide or window blur and resumes cleanly on return', () => {
  const fake = createFakeAudioContext();
  let nextId = 1;
  const service = createSoundService({
    createAudioContext: () => fake.context,
    setTimer: () => nextId++,
    clearTimer: () => {},
  });

  service.configure({ masterMuted: false, soundEnabled: true, musicEnabled: true });
  assert.equal(service.unlockFromGesture(), true);
  assert.equal(fake.context.state, 'running');
  assert.equal(service.isMusicPlaying(), true);

  // Window blur suspends running AudioContext and halts ambient music
  service.configure({}, { windowFocused: false });
  assert.equal(service.isMusicPlaying(), false);
  assert.equal(fake.getSuspendCalls(), 1);
  assert.equal(fake.context.state, 'suspended');

  // Window focus resumes music and context cleanly
  service.configure({}, { windowFocused: true });
  assert.equal(service.isMusicPlaying(), true);
  assert.equal(fake.context.state, 'running');

  // Page hidden (e.g. Android app switch) also suspends
  service.configure({}, { pageVisible: false });
  assert.equal(service.isMusicPlaying(), false);
  assert.equal(fake.getSuspendCalls(), 2);
});

test('handles unavailable Web Audio API gracefully without throwing', () => {
  const service = createSoundService({
    createAudioContext: () => null,
    setTimer: () => 1,
    clearTimer: () => {},
  });

  service.configure({ masterMuted: false, soundEnabled: true, musicEnabled: true });
  assert.equal(service.unlockFromGesture(), false);
  assert.equal(service.play('tap'), false);
  assert.equal(service.isMusicPlaying(), false);
});
