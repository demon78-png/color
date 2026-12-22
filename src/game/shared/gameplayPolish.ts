import type { AchievementDefinition } from '../../achievements/achievementDefinitions';
import { getLevelProgress } from '../../progression/levelCatalog';
import { calculateStarsForMoves } from '../../systems/profileManager';
import type { LevelStarRating, ModeProgressionState } from '../../types/level';

export type GameplayShortcutAction =
  | { type: 'container'; index: number }
  | { type: 'undo' }
  | { type: 'hint' }
  | { type: 'restart' };

export type PauseKeyAction = 'open_pause' | 'toggle_pause';

export type LevelListFilter = 'all' | 'remaining' | 'three_star' | 'perfect' | 'favorites';

export interface LiveStarPaceInfo {
  projectedStars: LevelStarRating;
  threeStarLimit: number;
  twoStarLimit: number;
  label: string;
}

export interface KeyboardTargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  getAttribute?: (name: string) => string | null;
  closest?: (selector: string) => unknown;
}

export interface ShortcutKeyEventLike {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  repeat?: boolean;
  defaultPrevented?: boolean;
  target?: KeyboardTargetLike | EventTarget | null;
}

const EDITABLE_ANCESTOR_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"], [role="textbox"], [role="combobox"]';

/**
 * Returns true if the target (or any ancestor) is a text-entry / editable control
 * where global game keyboard shortcuts must never intercept user input.
 */
export function isTextEntryTarget(
  target: KeyboardTargetLike | EventTarget | null | undefined,
): boolean {
  if (!target || typeof target !== 'object') {
    return false;
  }

  const candidate = target as KeyboardTargetLike;
  const tag = typeof candidate.tagName === 'string' ? candidate.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') {
    return true;
  }

  if (candidate.isContentEditable === true) {
    return true;
  }

  if (typeof candidate.getAttribute === 'function') {
    const contentEditable = candidate.getAttribute('contenteditable');
    if (
      contentEditable === 'true' ||
      contentEditable === '' ||
      contentEditable === 'plaintext-only'
    ) {
      return true;
    }

    const role = candidate.getAttribute('role')?.toLowerCase();
    if (role === 'textbox' || role === 'combobox') {
      return true;
    }
  }

  if (typeof candidate.closest === 'function') {
    try {
      if (candidate.closest(EDITABLE_ANCESTOR_SELECTOR)) {
        return true;
      }
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Shared guard for game and global keyboard shortcuts.
 * Respects modifiers, IME composition, repeated key-down holds, handled events,
 * and editable/text-entry controls on either the event target or activeElement.
 */
export function shouldIgnoreKeyboardShortcut(
  event: ShortcutKeyEventLike,
  activeElement?: KeyboardTargetLike | EventTarget | null,
): boolean {
  if (
    event.defaultPrevented ||
    event.isComposing ||
    event.keyCode === 229 ||
    event.key === 'Process' ||
    event.repeat
  ) {
    return true;
  }

  if (event.metaKey || event.ctrlKey || event.altKey) {
    return true;
  }

  if (isTextEntryTarget(event.target) || isTextEntryTarget(activeElement)) {
    return true;
  }

  return false;
}

/**
 * Maps desktop keyboard presses to non-intrusive gameplay controls.
 * Keys `1`–`9` select containers 0–8; `0` selects container 9 (when present).
 * `Z` triggers Undo, `H` triggers Hint, and `R` triggers Restart.
 */
export function parseGameplayShortcut(
  event: ShortcutKeyEventLike,
  containerCount: number,
  activeElement?: KeyboardTargetLike | EventTarget | null,
): GameplayShortcutAction | null {
  if (shouldIgnoreKeyboardShortcut(event, activeElement)) {
    return null;
  }

  const key = event.key;
  if (key >= '1' && key <= '9') {
    const index = Number(key) - 1;
    return index < containerCount ? { type: 'container', index } : null;
  }
  if (key === '0') {
    return 9 < containerCount ? { type: 'container', index: 9 } : null;
  }

  const lower = key.toLowerCase();
  if (lower === 'z') {
    return { type: 'undo' };
  }
  if (lower === 'h') {
    return { type: 'hint' };
  }
  if (lower === 'r') {
    return { type: 'restart' };
  }

  return null;
}

/**
 * Resolves circular ArrowLeft / ArrowRight container focus navigation across
 * any number of containers (including levels 100-500 with 10-14 containers).
 */
export function resolveArrowNavigationIndex(
  key: string,
  currentIndex: number | null,
  containerCount: number,
): number | null {
  if (containerCount <= 0) return null;
  if (key === 'ArrowRight') {
    if (currentIndex === null || currentIndex < 0 || currentIndex >= containerCount) {
      return 0;
    }
    return (currentIndex + 1) % containerCount;
  }
  if (key === 'ArrowLeft') {
    if (currentIndex === null || currentIndex < 0 || currentIndex >= containerCount) {
      return containerCount - 1;
    }
    return (currentIndex - 1 + containerCount) % containerCount;
  }
  return null;
}

/**
 * Single-owner Escape & Pause keyboard policy for gameplay screens.
 * While ANY modal dialog (including PauseMenuModal) is open, Escape is ignored here so
 * ModalDialog remains the sole Escape owner. `P` still toggles pause when no blocking modal is open.
 */
export function parsePauseKeyAction(
  event: ShortcutKeyEventLike,
  state: {
    paused: boolean;
    hasBlockingModal: boolean;
    hasOpenDialog?: boolean;
  },
  activeElement?: KeyboardTargetLike | EventTarget | null,
): PauseKeyAction | null {
  if (shouldIgnoreKeyboardShortcut(event, activeElement)) {
    return null;
  }

  if (state.hasBlockingModal) {
    return null;
  }

  const anyDialogOpen = Boolean(state.hasOpenDialog || state.paused);
  if (event.key === 'Escape') {
    return anyDialogOpen ? null : 'open_pause';
  }

  if (event.key.toLowerCase() === 'p') {
    if (state.hasOpenDialog && !state.paused) {
      return null;
    }
    return 'toggle_pause';
  }

  return null;
}

/**
 * Formats newly unlocked achievements together with their configured bonus coin amount
 * purely for UI presentation without granting duplicate rewards.
 */
export function formatAchievementUnlockSummary(
  achievements: readonly Pick<AchievementDefinition, 'title' | 'rewardCoins'>[],
): string {
  return achievements
    .map((achievement) => `${achievement.title} (+${achievement.rewardCoins} coins)`)
    .join(', ');
}

/**
 * Computes live projected star rating and thresholds matching profileManager star rules.
 */
export function getLiveStarPace(movesUsed: number, parMoves: number): LiveStarPaceInfo {
  const safePar = Math.max(1, Math.floor(parMoves));
  const threeStarLimit = safePar;
  const twoStarLimit = Math.ceil(safePar * 1.35);
  const projectedStars = calculateStarsForMoves(Math.max(1, movesUsed), safePar);

  const label =
    projectedStars === 3
      ? `3★ pace (≤ ${threeStarLimit})`
      : projectedStars === 2
        ? `2★ pace (≤ ${twoStarLimit})`
        : '1★ clear';

  return {
    projectedStars,
    threeStarLimit,
    twoStarLimit,
    label,
  };
}

/**
 * Filters a page slice of level numbers without altering level identities or unlock state.
 */
export function filterPagedLevelNumbers(
  levelNumbers: readonly number[],
  progression: ModeProgressionState,
  filter: LevelListFilter,
  favoriteLevels?: readonly number[],
): number[] {
  if (filter === 'all') {
    return [...levelNumbers];
  }

  const favSet = filter === 'favorites' ? new Set(favoriteLevels ?? []) : null;

  return levelNumbers.filter((num) => {
    if (filter === 'favorites') {
      return favSet ? favSet.has(num) : false;
    }
    const record = getLevelProgress(progression, num);
    if (filter === 'remaining') {
      return !record.completed;
    }
    if (filter === 'three_star') {
      return record.completed && record.stars === 3;
    }
    if (filter === 'perfect') {
      return record.completed && record.perfect === true;
    }
    return true;
  });
}

export function findNearestMatchingLevelPage(
  progression: ModeProgressionState,
  filter: LevelListFilter,
  currentPageIndex: number,
  levelsPerPage: number = 50,
  totalLevels: number = progression.totalConfiguredLevels,
  favoriteLevels?: readonly number[],
): {
  totalMatchingCount: number;
  nearestPageIndex: number | null;
  firstMatchLevelOnNearestPage: number | null;
} {
  const totalPages = Math.max(1, Math.ceil(totalLevels / levelsPerPage));
  const favSet = filter === 'favorites' ? new Set(favoriteLevels ?? []) : null;
  let totalMatchingCount = 0;
  let nearestPageIndex: number | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  let firstMatchLevelOnNearestPage: number | null = null;

  for (let page = 0; page < totalPages; page += 1) {
    const start = page * levelsPerPage + 1;
    const end = Math.min(totalLevels, start + levelsPerPage - 1);
    let pageFirstMatch: number | null = null;

    for (let lvl = start; lvl <= end; lvl += 1) {
      let matches: boolean;
      if (filter === 'favorites') {
        matches = favSet ? favSet.has(lvl) : false;
      } else {
        const record = getLevelProgress(progression, lvl);
        matches =
          filter === 'all' ||
          (filter === 'remaining' && !record.completed) ||
          (filter === 'three_star' && record.completed && record.stars === 3) ||
          (filter === 'perfect' && record.completed && record.perfect === true);
      }

      if (matches) {
        totalMatchingCount += 1;
        if (pageFirstMatch === null) {
          pageFirstMatch = lvl;
        }
      }
    }

    if (pageFirstMatch !== null) {
      const distance = Math.abs(page - currentPageIndex);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestPageIndex = page;
        firstMatchLevelOnNearestPage = pageFirstMatch;
      }
    }
  }

  return {
    totalMatchingCount,
    nearestPageIndex,
    firstMatchLevelOnNearestPage,
  };
}

/**
 * Bounded LRU hint cache keyed by canonical board layout string so undoing/re-opening
 * recent board states returns cached hint suggestions without re-running BFS.
 */
export class HintMoveCache<TMove> {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, TMove | null>();

  constructor(maxEntries: number = 32) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  get size(): number {
    return this.entries.size;
  }

  get(layoutKey: string): { hit: boolean; move: TMove | null } {
    if (!this.entries.has(layoutKey)) {
      return { hit: false, move: null };
    }
    const move = this.entries.get(layoutKey) ?? null;
    // Refresh recency
    this.entries.delete(layoutKey);
    this.entries.set(layoutKey, move);
    return { hit: true, move };
  }

  set(layoutKey: string, move: TMove | null): void {
    if (this.entries.has(layoutKey)) {
      this.entries.delete(layoutKey);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(layoutKey, move);
  }

  clear(): void {
    this.entries.clear();
  }
}
