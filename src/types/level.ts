import type { GameMode, PuzzleColorId } from './game';

export type DifficultyCategory =
  | 'beginner'
  | 'easy'
  | 'medium'
  | 'hard'
  | 'expert'
  | 'master';

export type LevelStarRating = 0 | 1 | 2 | 3;

export interface SeededLevelDefinition {
  mode: GameMode;
  levelNumber: number;
  seed: string;
  difficulty: DifficultyCategory;
  colorCount: number;
  containerCount: number;
  emptyContainerCount: number;
  capacity: number;
  parMoves: number;
  /**
   * Deterministic bottle/tube layout when a curated or generated level exists.
   * Validated configurations populate all 500 levels per mode in M4.
   */
  hasPlayableConfiguration?: boolean;
  previewContainers?: PuzzleColorId[][];
  generatorVersion?: string;
  verifiedAttempt?: number;
  solverMoves?: number;
  generationError?: string;
}

export interface LevelProgressRecord {
  levelNumber: number;
  unlocked: boolean;
  completed: boolean;
  stars: LevelStarRating;
  bestMoves: number | null;
  completedAtIso: string | null;
  /** Optional additive M16 Phase 2 personal-best fields (excluded paused/hidden time) */
  bestTimeSeconds?: number | null;
  bestMovesAchievedAtIso?: string | null;
  bestTimeAchievedAtIso?: string | null;
  completionCount?: number;
  lastCompletedAtIso?: string | null;
  /** Optional additive M16 Phase 4 Perfect Level badge fields */
  perfect?: boolean;
  perfectAchievedAtIso?: string | null;
}

export interface ModeProgressionState {
  mode: GameMode;
  totalConfiguredLevels: number;
  currentLevel: number;
  highestUnlockedLevel: number;
  records: Record<number, LevelProgressRecord>;
}
