/**
 * Explicit generator algorithm/version identifiers so saved seeds and level
 * layouts remain reproducible across reloads and devices.
 */
export const GENERATOR_ALGORITHM_VERSION = 'm4.1-v1';
export const WATER_GENERATOR_VERSION = 'water-m4.1-v1';
export const BALL_GENERATOR_VERSION = 'ball-m4.1-v1';

/**
 * Deterministic 32-bit FNV-1a hash of an arbitrary UTF-16 string.
 * Independent of platform, locale, and wall-clock time.
 */
export function hashSeedToUint32(seed: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface SeededRng {
  readonly seed: string;
  readonly initialState: number;
  /** Returns a deterministic float in [0, 1). */
  nextFloat(): number;
  /** Returns a deterministic integer in [minInclusive, maxInclusive]. */
  nextInt(minInclusive: number, maxInclusive: number): number;
  /** Returns a new deterministically shuffled copy of `items` (Fisher-Yates). */
  shuffle<T>(items: readonly T[]): T[];
  /** Picks one deterministic element from a non-empty readonly array. */
  pick<T>(items: readonly T[]): T;
}

/**
 * Deterministic Mulberry32 PRNG keyed by a string seed.
 * Never calls Math.random() or system clock APIs.
 */
export function createSeededRng(seed: string): SeededRng {
  const initialState = hashSeedToUint32(seed) || 0x6d2b79f5;
  let state = initialState >>> 0;

  const nextUint32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return (z ^ (z >>> 14)) >>> 0;
  };

  const nextFloat = (): number => nextUint32() / 4294967296;

  const nextInt = (minInclusive: number, maxInclusive: number): number => {
    const low = Math.ceil(Math.min(minInclusive, maxInclusive));
    const high = Math.floor(Math.max(minInclusive, maxInclusive));
    if (low === high) return low;
    const span = high - low + 1;
    return low + Math.floor(nextFloat() * span);
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = nextInt(0, i);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('Cannot pick an element from an empty array.');
    }
    return items[nextInt(0, items.length - 1)];
  };

  return {
    seed,
    initialState,
    nextFloat,
    nextInt,
    shuffle,
    pick,
  };
}

export function composeAttemptSeed(
  baseSeed: string,
  generatorVersion: string,
  attempt: number,
): string {
  return `${baseSeed}:${generatorVersion}:attempt-${attempt}`;
}
