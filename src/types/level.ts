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
   * Deterministic preview layout for M1 visual board rendering.
   * Full M4 puzzle generation & solver validation will populate all 1,000+ levels.
   */
  previewContainers?: PuzzleColorId[][];
}

export interface LevelProgressRecord {
  levelNumber: number;
  unlocked: boolean;
  completed: boolean;
  stars: LevelStarRating;
  bestMoves: number | null;
  completedAtIso: string | null;
}

export interface ModeProgressionState {
  mode: GameMode;
  totalConfiguredLevels: number;
  currentLevel: number;
  highestUnlockedLevel: number;
  records: Record<number, LevelProgressRecord>;
}
