import type { AchievementDefinition } from '../../achievements/achievementDefinitions';
import type { GameMode } from '../../types/game';
import { formatAchievementUnlockSummary } from './gameplayPolish';

export type VictoryCelebrationTier = 'perfect' | 'achievement' | 'record' | 'standard';

export interface VictoryCelebrationInput {
  mode: GameMode;
  starsEarned: number;
  isFirstRecord?: boolean;
  isNewBestMoves?: boolean;
  isNewBestTime?: boolean;
  perfectEarnedThisRun?: boolean;
  isNewlyPerfect?: boolean;
  newlyUnlockedAchievements?: AchievementDefinition[];
  leveledUp?: boolean;
  currentLevel?: number;
  reducedMotion?: boolean;
}

export interface VictoryCelebrationHighlight {
  id: 'perfect' | 'record' | 'achievement' | 'level_up';
  label: string;
  tone: 'gold' | 'emerald' | 'indigo' | 'sky';
}

export interface CelebrationParticle {
  id: number;
  leftPercent: number;
  driftPx: number;
  rotationDeg: number;
  delayMs: number;
  durationMs: number;
  color: string;
  shape: 'ribbon' | 'dot' | 'diamond';
  sizePx: number;
}

export interface VictoryCelebrationPlan {
  tier: VictoryCelebrationTier;
  hasPremiumCelebration: boolean;
  enableAnimations: boolean;
  showRecordBanner: boolean;
  recordBannerText: string | null;
  showPerfectBanner: boolean;
  perfectHeadline: string | null;
  showAchievementBanner: boolean;
  achievementSummary: string | null;
  headlineBadge: string | null;
  accentRingClass: string;
  trophySurfaceClass: string;
  trophyIconClass: string;
  confettiCount: number;
  palette: string[];
  highlights: VictoryCelebrationHighlight[];
  particles: CelebrationParticle[];
  ariaSummary: string;
}

const PERFECT_PALETTE = ['#fcd34d', '#f59e0b', '#fef08a', '#38bdf8', '#ffffff'];
const RECORD_PALETTE = ['#34d399', '#10b981', '#6ee7b7', '#fcd34d', '#e2e8f0'];
const ACHIEVEMENT_PALETTE = ['#c084fc', '#818cf8', '#fcd34d', '#f472b6', '#ffffff'];
const WATER_STANDARD_PALETTE = ['#38bdf8', '#0ea5e9', '#67e8f9', '#818cf8'];
const BALL_STANDARD_PALETTE = ['#c084fc', '#a855f7', '#e879f9', '#60a5fa'];

function buildDeterministicParticles(
  count: number,
  palette: string[],
): CelebrationParticle[] {
  if (count <= 0 || palette.length === 0) return [];
  const shapes: Array<'ribbon' | 'dot' | 'diamond'> = ['ribbon', 'dot', 'diamond'];
  const particles: CelebrationParticle[] = [];

  for (let i = 0; i < count; i += 1) {
    // Deterministic pseudo-random distribution so particles never flicker across re-renders
    const seedA = ((i * 37 + 13) % 97) / 97;
    const seedB = ((i * 53 + 29) % 89) / 89;
    const seedC = ((i * 19 + 7) % 83) / 83;

    const leftPercent = Math.round((6 + seedA * 88) * 10) / 10;
    const driftPx = Math.round((seedB - 0.5) * 96);
    const rotationDeg = Math.round((seedC > 0.5 ? 1 : -1) * (160 + seedA * 220));
    const delayMs = Math.round((i % 8) * 55 + seedC * 90);
    const durationMs = Math.round(1350 + seedB * 650);
    const shape = shapes[i % shapes.length];
    const sizePx = shape === 'ribbon' ? 8 + (i % 3) * 2 : 5 + (i % 3);

    particles.push({
      id: i,
      leftPercent,
      driftPx,
      rotationDeg,
      delayMs,
      durationMs,
      color: palette[i % palette.length],
      shape,
      sizePx,
    });
  }

  return particles;
}

export function resolveVictoryCelebration(
  input: VictoryCelebrationInput,
): VictoryCelebrationPlan {
  const {
    mode,
    starsEarned,
    isFirstRecord = false,
    isNewBestMoves = false,
    isNewBestTime = false,
    perfectEarnedThisRun = false,
    isNewlyPerfect = false,
    newlyUnlockedAchievements = [],
    leveledUp = false,
    currentLevel,
    reducedMotion = false,
  } = input;

  const showRecordBanner = !isFirstRecord && (isNewBestMoves || isNewBestTime);
  const recordBannerText = showRecordBanner
    ? isNewBestMoves && isNewBestTime
      ? 'New Personal Best: Fewest Moves & Fastest Time'
      : isNewBestMoves
        ? 'New Personal Best: Fewest Moves'
        : 'New Personal Best: Fastest Time'
    : null;

  const showPerfectBanner = Boolean(perfectEarnedThisRun);
  const perfectHeadline = showPerfectBanner
    ? isNewlyPerfect
      ? 'Perfect Level Badge Earned!'
      : 'Perfect Clear!'
    : null;

  const showAchievementBanner = newlyUnlockedAchievements.length > 0;
  const achievementSummary = showAchievementBanner
    ? formatAchievementUnlockSummary(newlyUnlockedAchievements)
    : null;

  const hasLevelUp = Boolean(leveledUp && currentLevel && currentLevel > 0);
  const hasPremiumCelebration =
    showPerfectBanner || showRecordBanner || showAchievementBanner || hasLevelUp;

  const highlights: VictoryCelebrationHighlight[] = [];
  if (showPerfectBanner && perfectHeadline) {
    highlights.push({ id: 'perfect', label: perfectHeadline, tone: 'gold' });
  }
  if (showRecordBanner && recordBannerText) {
    highlights.push({ id: 'record', label: recordBannerText, tone: 'emerald' });
  }
  if (showAchievementBanner && achievementSummary) {
    highlights.push({
      id: 'achievement',
      label: `Achievement Unlocked: ${achievementSummary}`,
      tone: 'indigo',
    });
  }
  if (hasLevelUp && currentLevel) {
    highlights.push({
      id: 'level_up',
      label: `Level Up to Player Level ${currentLevel}!`,
      tone: 'sky',
    });
  }

  let tier: VictoryCelebrationTier = 'standard';
  if (showPerfectBanner) {
    tier = 'perfect';
  } else if (showAchievementBanner) {
    tier = 'achievement';
  } else if (showRecordBanner) {
    tier = 'record';
  }

  const enableAnimations = !reducedMotion;

  let palette = mode === 'water' ? WATER_STANDARD_PALETTE : BALL_STANDARD_PALETTE;
  let confettiCount = starsEarned === 3 ? 12 : 8;
  let headlineBadge: string | null = null;
  let accentRingClass =
    mode === 'water' ? 'border-sky-300/40 bg-sky-400/12' : 'border-purple-300/40 bg-purple-400/12';
  let trophySurfaceClass =
    mode === 'water'
      ? 'bg-gradient-to-br from-amber-400/25 via-sky-400/20 to-indigo-500/25 border-amber-300/35 shadow-[0_10px_28px_rgba(251,191,36,0.22)]'
      : 'bg-gradient-to-br from-amber-400/25 via-purple-400/25 to-indigo-500/25 border-amber-300/35 shadow-[0_10px_28px_rgba(251,191,36,0.22)]';
  let trophyIconClass = 'text-amber-300';

  if (tier === 'perfect') {
    palette = PERFECT_PALETTE;
    confettiCount = 26;
    headlineBadge = isNewlyPerfect ? 'Flawless Badge Earned' : 'Flawless Clear';
    accentRingClass = 'border-amber-300/60 bg-amber-300/16';
    trophySurfaceClass =
      'bg-gradient-to-br from-amber-300/35 via-yellow-400/25 to-orange-400/20 border-amber-200/65 shadow-[0_12px_34px_rgba(251,191,36,0.38)]';
    trophyIconClass = 'text-amber-200';
  } else if (tier === 'achievement') {
    palette = ACHIEVEMENT_PALETTE;
    confettiCount = 22;
    headlineBadge = 'Achievement Unlocked';
    accentRingClass = 'border-fuchsia-300/50 bg-indigo-400/18';
    trophySurfaceClass =
      'bg-gradient-to-br from-amber-300/28 via-purple-400/30 to-indigo-500/30 border-fuchsia-200/55 shadow-[0_12px_32px_rgba(168,85,247,0.34)]';
    trophyIconClass = 'text-amber-200';
  } else if (tier === 'record') {
    palette = RECORD_PALETTE;
    confettiCount = 20;
    headlineBadge = 'New Personal Best';
    accentRingClass = 'border-emerald-300/55 bg-emerald-400/16';
    trophySurfaceClass =
      'bg-gradient-to-br from-emerald-300/30 via-teal-400/22 to-amber-300/20 border-emerald-200/55 shadow-[0_12px_32px_rgba(52,211,153,0.30)]';
    trophyIconClass = 'text-emerald-200';
  } else if (hasLevelUp) {
    confettiCount = 16;
    headlineBadge = `Level ${currentLevel} Reached`;
  }

  const finalConfettiCount = enableAnimations ? confettiCount : 0;
  const particles = buildDeterministicParticles(finalConfettiCount, palette);

  const summaryParts = [`Level complete with ${starsEarned} out of 3 stars.`];
  for (const h of highlights) {
    summaryParts.push(h.label);
  }

  return {
    tier,
    hasPremiumCelebration,
    enableAnimations,
    showRecordBanner,
    recordBannerText,
    showPerfectBanner,
    perfectHeadline,
    showAchievementBanner,
    achievementSummary,
    headlineBadge,
    accentRingClass,
    trophySurfaceClass,
    trophyIconClass,
    confettiCount: finalConfettiCount,
    palette,
    highlights,
    particles,
    ariaSummary: summaryParts.join(' '),
  };
}
