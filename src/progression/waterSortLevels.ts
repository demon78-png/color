import type { PuzzleColorId } from '../types/game';

/**
 * Curated, solvable Water Sort configurations for Levels 1 through 10.
 *
 * Internal bottle representation:
 * - Index `0` is the BOTTOM liquid unit in the bottle.
 * - Index `bottle.length - 1` (last element) is the TOP liquid unit.
 * - Every level uses capacity = 4 and includes 2 empty bottles.
 *
 * Levels 11–500 currently provide metadata/seeds only and await the M4
 * procedural puzzle generator and solver validator.
 */
export const CURATED_WATER_SORT_LEVELS: Record<number, readonly (readonly PuzzleColorId[])[]> = {
  1: [
    ['crimson', 'azure', 'amber', 'emerald'],
    ['emerald', 'crimson', 'azure', 'amber'],
    ['amber', 'emerald', 'crimson', 'azure'],
    ['azure', 'amber', 'emerald', 'crimson'],
    [],
    [],
  ],
  2: [
    ['teal', 'coral', 'gold', 'teal'],
    ['coral', 'gold', 'teal', 'coral'],
    ['gold', 'teal', 'coral', 'gold'],
    [],
    [],
  ],
  3: [
    ['violet', 'amber', 'azure', 'crimson'],
    ['azure', 'crimson', 'violet', 'amber'],
    ['crimson', 'violet', 'amber', 'azure'],
    ['amber', 'azure', 'crimson', 'violet'],
    [],
    [],
  ],
  4: [
    ['emerald', 'coral', 'teal', 'emerald'],
    ['teal', 'emerald', 'coral', 'gold'],
    ['gold', 'teal', 'emerald', 'coral'],
    ['coral', 'gold', 'teal', 'gold'],
    [],
    [],
  ],
  5: [
    ['azure', 'violet', 'lime', 'crimson'],
    ['lime', 'crimson', 'azure', 'violet'],
    ['crimson', 'azure', 'violet', 'lime'],
    ['violet', 'lime', 'crimson', 'azure'],
    [],
    [],
  ],
  6: [
    ['amber', 'teal', 'magenta', 'azure'],
    ['azure', 'amber', 'teal', 'magenta'],
    ['magenta', 'azure', 'amber', 'teal'],
    ['teal', 'magenta', 'azure', 'amber'],
    [],
    [],
  ],
  7: [
    ['crimson', 'gold', 'emerald', 'violet'],
    ['emerald', 'violet', 'crimson', 'teal'],
    ['teal', 'crimson', 'gold', 'emerald'],
    ['gold', 'teal', 'violet', 'gold'],
    ['violet', 'emerald', 'teal', 'crimson'],
    [],
    [],
  ],
  8: [
    ['azure', 'coral', 'lime', 'amber'],
    ['lime', 'amber', 'azure', 'magenta'],
    ['magenta', 'azure', 'coral', 'lime'],
    ['coral', 'magenta', 'amber', 'coral'],
    ['amber', 'lime', 'magenta', 'azure'],
    [],
    [],
  ],
  9: [
    ['teal', 'crimson', 'gold', 'indigo'],
    ['gold', 'indigo', 'teal', 'emerald'],
    ['emerald', 'teal', 'crimson', 'gold'],
    ['crimson', 'emerald', 'indigo', 'crimson'],
    ['indigo', 'gold', 'emerald', 'teal'],
    [],
    [],
  ],
  10: [
    ['violet', 'amber', 'azure', 'coral'],
    ['azure', 'coral', 'violet', 'lime'],
    ['lime', 'violet', 'amber', 'azure'],
    ['amber', 'lime', 'coral', 'amber'],
    ['coral', 'azure', 'lime', 'violet'],
    [],
    [],
  ],
};
