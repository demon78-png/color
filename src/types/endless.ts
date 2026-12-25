import type { GameMode, PuzzleColorId } from './game';
import type { ModeDifficultyConfig } from '../game/level-generation/difficultyConfig';
import type { SolvabilityReport } from '../game/level-generation/solvabilitySolver';

export type EndlessDifficultyBand =
  | 'warmup'
  | 'steady'
  | 'challenging'
  | 'intense'
  | 'apex';

export interface EndlessDifficultyMeta {
  band: EndlessDifficultyBand;
  label: string;
  stageIndex: number;
  config: ModeDifficultyConfig;
}

export interface EndlessRecentCompletion {
  runId: string;
  stageIndex: number;
  seed: string;
  difficultyBand: EndlessDifficultyBand;
  colorCount: number;
  movesUsed: number;
  parMoves: number;
  solverMoves: number;
  completedAtIso: string;
}

export interface EndlessModeActiveRun {
  runId: string;
  stageIndex: number;
  currentStreak: number;
  currentSeed: string;
  startedAtIso: string;
  updatedAtIso: string;
}

export interface EndlessSingleModeState {
  activeRun: EndlessModeActiveRun | null;
  bestStreak: number;
  totalCompleted: number;
  highestStageReached: number;
  bestMovesByColorCount: Record<string, number>;
  lastCompletedAtIso: string | null;
  recentCompletions: EndlessRecentCompletion[];
}

export interface EndlessModeState {
  water: EndlessSingleModeState;
  ball: EndlessSingleModeState;
}

export interface GeneratedEndlessStage {
  mode: GameMode;
  runId: string;
  stageIndex: number;
  seed: string;
  generatorVersion: string;
  attemptUsed: number;
  difficultyBand: EndlessDifficultyBand;
  difficultyLabel: string;
  difficultyConfig: ModeDifficultyConfig;
  containers: PuzzleColorId[][];
  capacity: number;
  parMoves: number;
  solverVerified: true;
  solvability: SolvabilityReport;
  generationDurationMs: number;
  fromCache: boolean;
}

export interface EndlessGenerationResult {
  ok: boolean;
  stage?: GeneratedEndlessStage;
  solverVerified: boolean;
  attemptsUsed: number;
  durationMs: number;
  error?: string;
}

export interface EndlessStageCompletionInput {
  runId: string;
  stageIndex: number;
  seed: string;
  difficultyBand: EndlessDifficultyBand;
  colorCount: number;
  movesUsed: number;
  parMoves: number;
  solverMoves: number;
  completedAtIso?: string;
}

export interface EndlessStageCompletionOutcome {
  ok: boolean;
  profile: import('./profile').PlayerProfile;
  mode: GameMode;
  completedStageIndex: number;
  nextStageIndex: number;
  nextSeed: string;
  currentStreak: number;
  bestStreak: number;
  isNewBestStreak: boolean;
  totalCompleted: number;
  error?: string;
}
