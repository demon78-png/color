import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  Lock,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { LevelMasteryModal } from '../components/mastery/LevelMasteryModal';
import { LevelGridCard } from '../components/progression/LevelGridCard';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { IconButton } from '../components/shared/IconButton';
import { ProgressBar } from '../components/shared/ProgressBar';
import { StatusBadge } from '../components/shared/StatusBadge';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import {
  filterPagedLevelNumbers,
  findNearestMatchingLevelPage,
  type LevelListFilter,
} from '../game/shared/gameplayPolish';
import {
  getDifficultyForLevel,
  getLevelProgress,
  getModeSummaryStats,
  getPlayableCountForMode,
  getTotalLevelsForMode,
} from '../progression/levelCatalog';
import {
  getDifficultyTierSummaries,
  getLevelCardDescriptor,
  getLevelPageSummaries,
  parseLevelJumpInput,
  resolveActiveTierForPage,
} from '../progression/levelSelectionSummary';
import { getFavoriteLevelsForMode } from '../profile/favoriteLevels';
import { getLevelMasteryRecord, getLevelMasterySummary } from '../profile/levelMastery';
import { getPerfectLevelsForMode } from '../profile/perfectLevels';
import type { GameMode } from '../types/game';
import type { DifficultyCategory } from '../types/level';
import type { PlayerProfile } from '../types/profile';
import { formatDifficultyLabel, formatNumber } from '../utils/format';

interface LevelSelectScreenProps {
  profile: PlayerProfile;
  initialMode: GameMode;
  onBack: () => void;
  onSelectLevel: (mode: GameMode, levelNumber: number) => void;
  onToggleFavoriteLevel?: (
    mode: GameMode,
    levelNumber: number,
  ) => { ok: boolean; favorited: boolean };
  onOpenMastery?: () => void;
  onClaimMastery?: (mode: GameMode, levelNumber: number) => { ok: boolean; coinsAwarded: number; xpAwarded: number };
}

const LEVELS_PER_PAGE = 50;

const LEVEL_FILTER_OPTIONS: Array<{ id: LevelListFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'remaining', label: 'Remaining' },
  { id: 'three_star', label: '3★' },
  { id: 'perfect', label: 'Perfect' },
  { id: 'favorites', label: 'Favorites' },
];

export const LevelSelectScreen: React.FC<LevelSelectScreenProps> = ({
  profile,
  initialMode,
  onBack,
  onSelectLevel,
  onToggleFavoriteLevel,
  onOpenMastery,
  onClaimMastery,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode);
  const [levelFilter, setLevelFilter] = useState<LevelListFilter>('all');
  const [jumpInput, setJumpInput] = useState('');
  const [jumpFeedback, setJumpFeedback] = useState<{
    tone: 'ready' | 'locked' | 'error';
    text: string;
  } | null>(null);
  const [highlightedLevel, setHighlightedLevel] = useState<number | null>(null);
  const [inspectMasteryLevel, setInspectMasteryLevel] = useState<number | null>(null);
  const masterySummary = useMemo(() => getLevelMasterySummary(profile), [profile]);
  const activeModeMastery = selectedMode === 'water' ? masterySummary.water : masterySummary.ball;
  const [preferredTier, setPreferredTier] = useState<DifficultyCategory | null>(() =>
    getDifficultyForLevel(profile.progression[initialMode].currentLevel),
  );
  const [pageIndex, setPageIndex] = useState(() =>
    Math.floor((profile.progression[initialMode].currentLevel - 1) / LEVELS_PER_PAGE),
  );

  const waterProgression = profile.progression.water;
  const ballProgression = profile.progression.ball;
  const waterSummary = useMemo(
    () => getModeSummaryStats(waterProgression),
    [waterProgression],
  );
  const ballSummary = useMemo(
    () => getModeSummaryStats(ballProgression),
    [ballProgression],
  );

  const totalLevels = getTotalLevelsForMode(selectedMode);
  const totalPages = Math.ceil(totalLevels / LEVELS_PER_PAGE);
  const progression = profile.progression[selectedMode];
  const summary = selectedMode === 'water' ? waterSummary : ballSummary;
  const playableCount = getPlayableCountForMode(selectedMode);
  const modeDisplayName = selectedMode === 'water' ? 'Water Sort' : 'Ball Sort';

  const tierSummaries = useMemo(
    () => getDifficultyTierSummaries(progression),
    [progression],
  );
  const pageSummaries = useMemo(
    () => getLevelPageSummaries(progression, LEVELS_PER_PAGE),
    [progression],
  );

  const pageStart = pageIndex * LEVELS_PER_PAGE + 1;
  const pageEnd = Math.min(totalLevels, pageStart + LEVELS_PER_PAGE - 1);
  const activeTierId = resolveActiveTierForPage(
    pageStart,
    pageEnd,
    preferredTier,
    progression.currentLevel,
  );
  const activeTierSummary =
    tierSummaries.find((t) => t.id === activeTierId) ?? tierSummaries[0];

  const levelNumbers = useMemo(
    () =>
      Array.from({ length: pageEnd - pageStart + 1 }, (_, i) => pageStart + i),
    [pageEnd, pageStart],
  );

  const waterFavorites = useMemo(
    () => getFavoriteLevelsForMode(profile, 'water'),
    [profile],
  );
  const ballFavorites = useMemo(
    () => getFavoriteLevelsForMode(profile, 'ball'),
    [profile],
  );
  const activeModeFavorites = selectedMode === 'water' ? waterFavorites : ballFavorites;
  const activeFavoriteSet = useMemo(
    () => new Set(activeModeFavorites),
    [activeModeFavorites],
  );
  const currentLevelFavorited = activeFavoriteSet.has(progression.currentLevel);

  const waterPerfectLevels = useMemo(
    () => getPerfectLevelsForMode(profile, 'water'),
    [profile],
  );
  const ballPerfectLevels = useMemo(
    () => getPerfectLevelsForMode(profile, 'ball'),
    [profile],
  );
  const activeModePerfectLevels =
    selectedMode === 'water' ? waterPerfectLevels : ballPerfectLevels;
  const isCrossPageFilter = levelFilter === 'favorites' || levelFilter === 'perfect';

  const displayedLevelNumbers = useMemo(() => {
    if (levelFilter === 'favorites') {
      return activeModeFavorites;
    }
    if (levelFilter === 'perfect') {
      return activeModePerfectLevels;
    }
    return filterPagedLevelNumbers(
      levelNumbers,
      progression,
      levelFilter,
      activeModeFavorites,
    );
  }, [activeModeFavorites, activeModePerfectLevels, levelFilter, levelNumbers, progression]);

  const filterMatchInfo = useMemo(
    () =>
      levelFilter === 'all' || isCrossPageFilter
        ? null
        : findNearestMatchingLevelPage(
            progression,
            levelFilter,
            pageIndex,
            LEVELS_PER_PAGE,
            totalLevels,
            activeModeFavorites,
          ),
    [activeModeFavorites, isCrossPageFilter, levelFilter, pageIndex, progression, totalLevels],
  );

  const currentOnThisPage =
    progression.currentLevel >= pageStart && progression.currentLevel <= pageEnd;
  const currentDifficulty = getDifficultyForLevel(progression.currentLevel);
  const playableRangeLabel = playableCount === 1 ? '1' : `1–${playableCount}`;

  const handleModeSwitch = (mode: GameMode) => {
    if (mode === selectedMode) return;
    soundService.play('tap');
    const nextProgression = profile.progression[mode];
    setSelectedMode(mode);
    setHighlightedLevel(null);
    setJumpFeedback(null);
    setPreferredTier(getDifficultyForLevel(nextProgression.currentLevel));
    setPageIndex(
      Math.floor((nextProgression.currentLevel - 1) / LEVELS_PER_PAGE),
    );
  };

  const jumpToLevel = (
    levelNumber: number,
    options: { highlight?: boolean; tier?: DifficultyCategory | null } = {},
  ) => {
    const clamped = Math.max(1, Math.min(totalLevels, Math.floor(levelNumber)));
    soundService.play('tap');
    setPageIndex(Math.floor((clamped - 1) / LEVELS_PER_PAGE));
    setHighlightedLevel(options.highlight ? clamped : null);
    setPreferredTier(
      options.tier !== undefined ? options.tier : getDifficultyForLevel(clamped),
    );
  };

  const handleSelectDifficultyTier = (tierId: DifficultyCategory, minLevel: number) => {
    if (levelFilter === 'three_star') {
      setLevelFilter('all');
    }
    setJumpFeedback(null);
    jumpToLevel(minLevel, { highlight: true, tier: tierId });
  };

  const handleSelectPage = (nextPageIndex: number) => {
    const clampedPage = Math.max(0, Math.min(totalPages - 1, nextPageIndex));
    soundService.play('tap');
    setPageIndex(clampedPage);
    setHighlightedLevel(null);
    setJumpFeedback(null);
    setPreferredTier(null);
  };

  const handleJumpSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseLevelJumpInput(jumpInput, totalLevels);
    if (!parsed.valid) {
      setJumpFeedback({ tone: 'error', text: parsed.message });
      return;
    }

    const target = parsed.levelNumber;
    if (levelFilter !== 'all') {
      setLevelFilter('all');
    }
    jumpToLevel(target, { highlight: true });
    setJumpInput(String(target));

    const record = getLevelProgress(progression, target);
    if (record.unlocked) {
      setJumpFeedback({
        tone: 'ready',
        text: `Level ${target} (${formatDifficultyLabel(getDifficultyForLevel(target))}) highlighted and ready to play.`,
      });
    } else {
      setJumpFeedback({
        tone: 'locked',
        text: `Level ${target} is locked. Unlock it by completing up to Level ${progression.highestUnlockedLevel}.`,
      });
    }
  };

  return (
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Level Selection"
        subtitle={`${formatNumber(totalLevels)} Seeded Levels per Mode · 1,000 Total`}
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10 animate-screen-enter">
        {/* 1. Dual-Mode Progress Summary & Quick Mode Switcher */}
        <GlassPanel className="p-4 sm:p-6 space-y-4" data-testid="level-select-summary">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* Water Sort Summary Card */}
            <button
              type="button"
              data-testid="mode-tab-water"
              aria-pressed={selectedMode === 'water'}
              onClick={() => handleModeSwitch('water')}
              className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                selectedMode === 'water'
                  ? 'bg-sky-500/16 border-sky-400/55 shadow-[0_8px_24px_rgba(14,165,233,0.14)]'
                  : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-base sm:text-lg font-bold text-white">
                    Water Sort
                  </span>
                  {selectedMode === 'water' && (
                    <StatusBadge tone="accent" className="bg-sky-500/18 border-sky-400/35 text-sky-200">
                      Viewing
                    </StatusBadge>
                  )}
                </div>
                <span className="font-mono-num text-xs font-semibold text-sky-200 shrink-0">
                  {waterSummary.completionPercent}%
                </span>
              </div>

              <div className="mt-2.5 space-y-2">
                <ProgressBar
                  value={waterSummary.completedCount}
                  max={waterProgression.totalConfiguredLevels}
                  label="Water Sort completion percentage"
                  barClassName="bg-gradient-to-r from-sky-400 to-cyan-300"
                  size="xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-slate-300">
                  <span>
                    {waterSummary.completedCount} / {waterProgression.totalConfiguredLevels} Solved
                  </span>
                  <span>Unlocked: Lvl {waterProgression.highestUnlockedLevel}</span>
                  <span className="text-amber-200">
                    {formatNumber(waterSummary.totalStars)} / {formatNumber(waterSummary.maxStars)} ★
                  </span>
                </div>
              </div>
            </button>

            {/* Ball Sort Summary Card */}
            <button
              type="button"
              data-testid="mode-tab-ball"
              aria-pressed={selectedMode === 'ball'}
              onClick={() => handleModeSwitch('ball')}
              className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 ${
                selectedMode === 'ball'
                  ? 'bg-purple-500/16 border-purple-400/55 shadow-[0_8px_24px_rgba(168,85,247,0.14)]'
                  : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.07]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-display text-base sm:text-lg font-bold text-white">
                    Ball Sort
                  </span>
                  {selectedMode === 'ball' && (
                    <StatusBadge tone="accent">Viewing</StatusBadge>
                  )}
                </div>
                <span className="font-mono-num text-xs font-semibold text-purple-200 shrink-0">
                  {ballSummary.completionPercent}%
                </span>
              </div>

              <div className="mt-2.5 space-y-2">
                <ProgressBar
                  value={ballSummary.completedCount}
                  max={ballProgression.totalConfiguredLevels}
                  label="Ball Sort completion percentage"
                  barClassName="bg-gradient-to-r from-purple-400 to-fuchsia-400"
                  size="xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-slate-300">
                  <span>
                    {ballSummary.completedCount} / {ballProgression.totalConfiguredLevels} Solved
                  </span>
                  <span>Unlocked: Lvl {ballProgression.highestUnlockedLevel}</span>
                  <span className="text-amber-200">
                    {formatNumber(ballSummary.totalStars)} / {formatNumber(ballSummary.maxStars)} ★
                  </span>
                </div>
              </div>
            </button>
          </div>

          {/* Active Mode Quick Continue Strip */}
          <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-medium text-white">
                <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                <span>
                  {modeDisplayName} Current: Level {progression.currentLevel}
                </span>
              </span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span>{formatDifficultyLabel(currentDifficulty)}</span>
              <span className="text-slate-400" aria-hidden="true">·</span>
              <span className="font-mono-num text-slate-200">
                {summary.completedCount} solved ({summary.completionPercent}%)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <GameButton
                variant="secondary"
                size="sm"
                data-testid="level-select-inspect-mastery"
                onClick={() => {
                  soundService.play('tap');
                  setInspectMasteryLevel(highlightedLevel ?? progression.currentLevel);
                }}
              >
                <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Mastery ({activeModeMastery.bronzeCount + activeModeMastery.silverCount + activeModeMastery.goldCount})</span>
              </GameButton>
              {onOpenMastery && (
                <GameButton
                  variant="ghost"
                  size="sm"
                  data-testid="level-select-open-mastery-dashboard"
                  onClick={() => {
                    soundService.play('tap');
                    onOpenMastery();
                  }}
                >
                  <span>All Mastery</span>
                </GameButton>
              )}
              {onToggleFavoriteLevel && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  data-testid="level-select-favorite-current"
                  aria-pressed={currentLevelFavorited}
                  onClick={() => {
                    soundService.play('tap');
                    onToggleFavoriteLevel(selectedMode, progression.currentLevel);
                  }}
                >
                  <Heart
                    className={`w-3.5 h-3.5 shrink-0 ${
                      currentLevelFavorited ? 'fill-rose-400 text-rose-300' : ''
                    }`}
                  />
                  <span>
                    {currentLevelFavorited ? 'Favorited' : 'Favorite'}
                  </span>
                </GameButton>
              )}
              {!currentOnThisPage && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  data-testid="level-jump-current-btn"
                  onClick={() => jumpToLevel(progression.currentLevel, { highlight: true })}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" />
                  <span>Locate Lvl {progression.currentLevel}</span>
                </GameButton>
              )}
              <GameButton
                variant={selectedMode === 'water' ? 'cyan' : 'violet'}
                size="sm"
                data-testid="level-select-play-current"
                onClick={() => onSelectLevel(selectedMode, progression.currentLevel)}
              >
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span>Play Level {progression.currentLevel}</span>
              </GameButton>
            </div>
          </div>
        </GlassPanel>

        {/* 2. Difficulty Tiers Explorer (All 6 Tiers) */}
        <GlassPanel className="p-4 sm:p-5 space-y-3.5" data-testid="difficulty-tiers-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                Difficulty Tiers
              </h2>
              <p className="text-xs text-slate-300/80">
                Select any tier to jump to its starting levels ({activeTierSummary.label} active: {activeTierSummary.rangeLabel})
              </p>
            </div>
            <span className="text-xs font-mono-num text-slate-300">
              6 Tiers · 1–{totalLevels}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {tierSummaries.map((tier) => {
              const isSelected = activeTierId === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  data-testid={`difficulty-tier-${tier.id}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectDifficultyTier(tier.id, tier.minLevel)}
                  className={`text-left rounded-2xl p-3 border transition-colors cursor-pointer touch-manipulation flex flex-col justify-between gap-2 min-h-[96px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    isSelected
                      ? tier.activeBorderClass
                      : tier.isUnlocked
                        ? 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                        : 'bg-white/[0.02] border-white/[0.07] hover:bg-white/[0.05] text-slate-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="min-w-0">
                      <span
                        className={`font-display text-sm font-bold block truncate ${
                          isSelected
                            ? tier.activeTextClass
                            : tier.isUnlocked
                              ? 'text-white'
                              : 'text-slate-300'
                        }`}
                      >
                        {tier.label}
                      </span>
                      <span className="font-mono-num text-[11px] text-slate-300/80">
                        Lvl {tier.rangeLabel}
                      </span>
                    </div>
                    {!tier.isUnlocked ? (
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : tier.isCompleted ? (
                      <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <ProgressBar
                      value={tier.completedCount}
                      max={tier.totalLevels}
                      label={`${tier.label} tier completion`}
                      barClassName={tier.accentBarClass}
                      size="xs"
                    />
                    <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-300">
                      <span>
                        {tier.completedCount}/{tier.totalLevels}
                      </span>
                      <span className="text-amber-200/90 inline-flex items-center gap-0.5">
                        {tier.starsEarned}
                        <Star className="w-2.5 h-2.5 fill-amber-300 text-amber-300" aria-hidden="true" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </GlassPanel>

        {/* 3. Level Browsing, Filters, Jump & Paged Grid */}
        <GlassPanel className="p-4 sm:p-6 space-y-5">
          {/* Header Row + Direct Jump */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                {levelFilter === 'favorites' ? (
                  <>
                    Favorite {modeDisplayName} Levels{' '}
                    <span className="font-mono-num text-rose-300">
                      ({activeModeFavorites.length})
                    </span>
                  </>
                ) : levelFilter === 'perfect' ? (
                  <>
                    Perfect {modeDisplayName} Levels{' '}
                    <span className="font-mono-num text-amber-300">
                      ({activeModePerfectLevels.length})
                    </span>
                  </>
                ) : (
                  <>
                    Levels <span className="font-mono-num">{pageStart}–{pageEnd}</span>
                  </>
                )}
              </h2>
              <p className="text-xs text-slate-300/80 mt-0.5">
                {levelFilter === 'favorites'
                  ? `Showing all saved favorites across all ${totalLevels} ${modeDisplayName} levels.`
                  : levelFilter === 'perfect'
                    ? `Showing all Perfect Badge clears (3★ with no Undo, Hint, or Extra container) across ${totalLevels} ${modeDisplayName} levels.`
                    : playableCount < totalLevels
                      ? `Playable ${modeDisplayName} ${playableCount === 1 ? 'level' : 'levels'} ${playableRangeLabel} ready now.`
                      : `All ${totalLevels} ${modeDisplayName} levels ready to play.`}
                {filterMatchInfo && (
                  <span className="ml-2 text-indigo-200 font-mono-num">
                    · {filterMatchInfo.totalMatchingCount} matching across {totalLevels}
                  </span>
                )}
              </p>
            </div>

            <form
              noValidate
              onSubmit={handleJumpSubmit}
              className="flex items-center gap-1.5 self-start md:self-auto"
              aria-label="Jump to level number"
            >
              <label htmlFor="level-jump-input" className="sr-only">
                Jump to level number (1 to {totalLevels})
              </label>
              <input
                id="level-jump-input"
                type="number"
                min={1}
                max={totalLevels}
                inputMode="numeric"
                value={jumpInput}
                onChange={(e) => {
                  setJumpInput(e.target.value);
                  if (jumpFeedback) setJumpFeedback(null);
                }}
                placeholder={`Go #1–${totalLevels}`}
                data-testid="level-jump-input"
                className="w-32 min-h-[40px] px-3 rounded-xl bg-white/8 border border-white/15 text-xs sm:text-sm text-white placeholder-slate-400 font-mono-num focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <GameButton
                type="submit"
                variant="secondary"
                size="sm"
                data-testid="level-jump-submit"
                aria-label="Go to entered level"
              >
                <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Go</span>
              </GameButton>
            </form>
          </div>

          {jumpFeedback && (
            <div
              role="status"
              data-testid="level-jump-feedback"
              className={`rounded-xl px-3.5 py-2 text-xs border flex items-center justify-between gap-2 ${
                jumpFeedback.tone === 'ready'
                  ? 'bg-emerald-500/12 border-emerald-400/35 text-emerald-100'
                  : jumpFeedback.tone === 'locked'
                    ? 'bg-amber-500/12 border-amber-400/30 text-amber-100'
                    : 'bg-rose-500/12 border-rose-400/30 text-rose-100'
              }`}
            >
              <span>{jumpFeedback.text}</span>
              {highlightedLevel !== null &&
                getLevelProgress(progression, highlightedLevel).unlocked && (
                  <button
                    type="button"
                    onClick={() => onSelectLevel(selectedMode, highlightedLevel)}
                    className="font-semibold underline underline-offset-2 text-white hover:text-emerald-200 cursor-pointer shrink-0"
                  >
                    Play #{highlightedLevel}
                  </button>
                )}
            </div>
          )}

          {/* Filter Tabs + Prev/Next Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              className="flex flex-wrap p-1 rounded-xl bg-white/[0.06] border border-white/10 self-start gap-0.5"
              role="group"
              aria-label="Filter levels"
            >
              {LEVEL_FILTER_OPTIONS.map((option) => {
                const active = levelFilter === option.id;
                const favCount = option.id === 'favorites' ? activeModeFavorites.length : 0;
                const perfectCount =
                  option.id === 'perfect' ? activeModePerfectLevels.length : 0;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-testid={`level-filter-${option.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      soundService.play('tap');
                      setLevelFilter(option.id);
                    }}
                    className={`min-h-[38px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      active
                        ? 'bg-indigo-500/35 text-white border border-indigo-400/45'
                        : 'text-slate-300 hover:text-white border border-transparent'
                    }`}
                  >
                    {option.id === 'perfect' && (
                      <ShieldCheck
                        className={`w-3 h-3 shrink-0 ${
                          perfectCount > 0 || active ? 'text-amber-300' : ''
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    {option.id === 'favorites' && (
                      <Heart
                        className={`w-3 h-3 shrink-0 ${
                          favCount > 0 || active ? 'fill-rose-400 text-rose-300' : ''
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{option.label}</span>
                    {option.id === 'perfect' && perfectCount > 0 && (
                      <span className="font-mono-num text-[11px] text-amber-200">
                        ({perfectCount})
                      </span>
                    )}
                    {option.id === 'favorites' && favCount > 0 && (
                      <span className="font-mono-num text-[11px] text-rose-200">
                        ({favCount})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {!isCrossPageFilter && (
              <div className="flex items-center justify-between sm:justify-end gap-2">
                <span className="font-mono-num text-xs sm:text-sm text-slate-300 mr-1">
                  Page {pageIndex + 1} / {totalPages}
                </span>
                <IconButton
                  variant="subtle"
                  size="sm"
                  data-testid="level-page-prev"
                  onClick={() => handleSelectPage(pageIndex - 1)}
                  disabled={pageIndex === 0}
                  aria-label="Previous 50 levels"
                >
                  <ChevronLeft className="w-5 h-5" />
                </IconButton>
                <IconButton
                  variant="subtle"
                  size="sm"
                  data-testid="level-page-next"
                  onClick={() => handleSelectPage(pageIndex + 1)}
                  disabled={pageIndex >= totalPages - 1}
                  aria-label="Next 50 levels"
                >
                  <ChevronRight className="w-5 h-5" />
                </IconButton>
              </div>
            )}
          </div>

          {/* 10-Page Direct Selector Strip */}
          {!isCrossPageFilter && (
            <div
              className="grid grid-cols-5 lg:grid-cols-10 gap-1.5"
              role="navigation"
              aria-label="Level page selector"
            >
              {pageSummaries.map((pg) => {
                const active = pg.pageIndex === pageIndex;
                const pageHasUnlocks = pg.unlockedOnPage > 0;
                return (
                  <button
                    key={pg.pageIndex}
                    type="button"
                    data-testid={`level-page-btn-${pg.pageIndex}`}
                    aria-current={active ? 'page' : undefined}
                    aria-label={`Levels ${pg.label}, ${pg.completedOnPage} of ${pg.totalOnPage} completed`}
                    onClick={() => handleSelectPage(pg.pageIndex)}
                    className={`min-h-[38px] px-1.5 py-1 rounded-xl border text-[11px] font-mono-num transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      active
                        ? selectedMode === 'water'
                          ? 'bg-sky-500/24 border-sky-400/55 text-white font-semibold'
                          : 'bg-purple-500/24 border-purple-400/55 text-white font-semibold'
                        : pageHasUnlocks
                          ? 'bg-white/[0.05] border-white/12 text-slate-200 hover:bg-white/[0.09]'
                          : 'bg-white/[0.02] border-white/[0.07] text-slate-400 hover:bg-white/[0.05]'
                    }`}
                  >
                    {pg.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Compact State Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300/85 pt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2.5 h-2.5 rounded-sm border ${
                  selectedMode === 'water'
                    ? 'bg-sky-500/40 border-sky-300'
                    : 'bg-purple-500/40 border-purple-300'
                }`}
                aria-hidden="true"
              />
              Current
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm bg-emerald-500/25 border border-emerald-400/60"
                aria-hidden="true"
              />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm bg-indigo-500/25 border border-indigo-400/50"
                aria-hidden="true"
              />
              Unlocked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm bg-white/[0.04] border border-white/15"
                aria-hidden="true"
              />
              Locked
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3 h-3 text-amber-300" aria-hidden="true" />
              Perfect
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Heart className="w-3 h-3 fill-rose-400 text-rose-300" aria-hidden="true" />
              Favorited
            </span>
          </div>

          {/* Paged Level Cards Grid or Empty Filter State */}
          {displayedLevelNumbers.length === 0 ? (
            <div
              className="py-10 px-4 text-center space-y-3 rounded-2xl bg-white/[0.03] border border-white/10"
              data-testid="level-filter-empty"
            >
              {levelFilter === 'favorites' ? (
                <>
                  <Heart
                    className="w-7 h-7 text-rose-300/60 mx-auto"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold text-white">
                    No favorite {modeDisplayName} levels yet
                  </p>
                  <p className="text-xs text-slate-300/80 max-w-md mx-auto">
                    Tap the heart button inside any level, pause menu, victory screen, or the Favorite button above to save levels for quick replay.
                  </p>
                </>
              ) : levelFilter === 'perfect' ? (
                <>
                  <ShieldCheck
                    className="w-7 h-7 text-amber-300/60 mx-auto"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-semibold text-white">
                    No Perfect {modeDisplayName} levels yet
                  </p>
                  <p className="text-xs text-slate-300/80 max-w-md mx-auto">
                    Earn a Perfect Level Badge by finishing any level with 3★ (at or under par moves) without using Undo, Hint, or an Extra{' '}
                    {selectedMode === 'water' ? 'bottle' : 'tube'}.
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-300">
                  {filterMatchInfo && filterMatchInfo.totalMatchingCount === 0
                    ? `No levels in ${modeDisplayName} currently match the `
                    : 'No levels on this page match the '}
                  <span className="font-semibold text-white">
                    {LEVEL_FILTER_OPTIONS.find((opt) => opt.id === levelFilter)?.label}
                  </span>{' '}
                  filter.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {filterMatchInfo &&
                  filterMatchInfo.nearestPageIndex !== null &&
                  filterMatchInfo.firstMatchLevelOnNearestPage !== null && (
                    <GameButton
                      variant="cyan"
                      size="sm"
                      data-testid="level-filter-jump-match"
                      onClick={() => {
                        soundService.play('tap');
                        setPageIndex(filterMatchInfo.nearestPageIndex!);
                      }}
                    >
                      Jump to Page {filterMatchInfo.nearestPageIndex + 1} (Level{' '}
                      {filterMatchInfo.firstMatchLevelOnNearestPage})
                    </GameButton>
                  )}
                <GameButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    soundService.play('tap');
                    setLevelFilter('all');
                  }}
                >
                  Show All Levels
                </GameButton>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-2.5 sm:gap-3"
                data-testid="level-cards-grid"
              >
                {displayedLevelNumbers.map((num) => {
                  const descriptor = getLevelCardDescriptor(
                    progression,
                    selectedMode,
                    num,
                  );
                  return (
                    <LevelGridCard
                      key={num}
                      mode={selectedMode}
                      descriptor={descriptor}
                      isHighlighted={num === highlightedLevel}
                      isFavorited={activeFavoriteSet.has(num)}
                      isPerfect={descriptor.perfect}
                      masteryRecord={getLevelMasteryRecord(profile, selectedMode, num)}
                      onSelect={(lvl) => {
                        soundService.play('tap');
                        onSelectLevel(selectedMode, lvl);
                      }}
                    />
                  );
                })}
              </div>

              {levelFilter === 'favorites' && onToggleFavoriteLevel && (
                <div
                  data-testid="favorites-manage-list"
                  className="pt-3 border-t border-white/10 space-y-2"
                >
                  <p className="text-xs font-semibold text-slate-300">
                    Manage Saved Favorites
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {displayedLevelNumbers.map((num) => (
                      <button
                        key={`remove-fav-${num}`}
                        type="button"
                        data-testid={`unfavorite-level-${num}`}
                        aria-label={`Remove ${modeDisplayName} Level ${num} from favorites`}
                        onClick={() => {
                          soundService.play('tap');
                          onToggleFavoriteLevel(selectedMode, num);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/22 border border-rose-400/30 text-xs font-medium text-rose-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                      >
                        <Heart className="w-3 h-3 fill-rose-400 text-rose-300 shrink-0" aria-hidden="true" />
                        <span className="font-mono-num">Lvl {num}</span>
                        <span className="text-rose-200/80" aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </GlassPanel>
      </main>

      {inspectMasteryLevel !== null && (
        <LevelMasteryModal
          open
          profile={profile}
          mode={selectedMode}
          levelNumber={inspectMasteryLevel}
          onPlayLevel={onSelectLevel}
          onClaimMastery={onClaimMastery}
          onClose={() => setInspectMasteryLevel(null)}
        />
      )}
    </div>
  );
};
