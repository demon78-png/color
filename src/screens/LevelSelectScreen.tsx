import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Lock, Search, Star } from 'lucide-react';
import { soundService } from '../audio/soundService';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { LEVEL_DIFFICULTY_RANGES } from '../game/level-generation/difficultyConfig';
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
  isLevelPlayable,
} from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import type { DifficultyCategory } from '../types/level';
import type { PlayerProfile } from '../types/profile';
import { formatDifficultyLabel } from '../utils/format';

interface LevelSelectScreenProps {
  profile: PlayerProfile;
  initialMode: GameMode;
  onBack: () => void;
  onSelectLevel: (mode: GameMode, levelNumber: number) => void;
}

const LEVELS_PER_PAGE = 50;

const DIFFICULTY_RANGES: Array<{
  id: DifficultyCategory;
  label: string;
  minLevel: number;
  maxLevel: number;
}> = [
  { id: 'beginner', label: 'Beginner (1–20)', ...LEVEL_DIFFICULTY_RANGES.beginner },
  { id: 'easy', label: 'Easy (21–80)', ...LEVEL_DIFFICULTY_RANGES.easy },
  { id: 'medium', label: 'Medium (81–180)', ...LEVEL_DIFFICULTY_RANGES.medium },
  { id: 'hard', label: 'Hard (181–320)', ...LEVEL_DIFFICULTY_RANGES.hard },
  { id: 'expert', label: 'Expert (321–430)', ...LEVEL_DIFFICULTY_RANGES.expert },
  { id: 'master', label: 'Master (431–500)', ...LEVEL_DIFFICULTY_RANGES.master },
];

const LEVEL_FILTER_OPTIONS: Array<{ id: LevelListFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'remaining', label: 'Remaining' },
  { id: 'three_star', label: '3★' },
];

export const LevelSelectScreen: React.FC<LevelSelectScreenProps> = ({
  profile,
  initialMode,
  onBack,
  onSelectLevel,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode);
  const [levelFilter, setLevelFilter] = useState<LevelListFilter>('all');
  const [jumpInput, setJumpInput] = useState('');
  const [highlightedLevel, setHighlightedLevel] = useState<number | null>(null);
  const [pageIndex, setPageIndex] = useState(() =>
    Math.floor((profile.progression[initialMode].currentLevel - 1) / LEVELS_PER_PAGE),
  );

  const totalLevels = getTotalLevelsForMode(selectedMode);
  const totalPages = Math.ceil(totalLevels / LEVELS_PER_PAGE);
  const progression = profile.progression[selectedMode];
  const summary = getModeSummaryStats(progression);
  const playableCount = getPlayableCountForMode(selectedMode);
  const modeDisplayName = selectedMode === 'water' ? 'Water Sort' : 'Ball Sort';

  const pageStart = pageIndex * LEVELS_PER_PAGE + 1;
  const pageEnd = Math.min(totalLevels, pageStart + LEVELS_PER_PAGE - 1);
  const levelNumbers = Array.from(
    { length: pageEnd - pageStart + 1 },
    (_, i) => pageStart + i,
  );
  const displayedLevelNumbers = filterPagedLevelNumbers(
    levelNumbers,
    progression,
    levelFilter,
  );
  const filterMatchInfo =
    levelFilter === 'all'
      ? null
      : findNearestMatchingLevelPage(
          progression,
          levelFilter,
          pageIndex,
          LEVELS_PER_PAGE,
          totalLevels,
        );
  const currentOnThisPage =
    progression.currentLevel >= pageStart && progression.currentLevel <= pageEnd;

  const handleModeSwitch = (mode: GameMode) => {
    soundService.play('tap');
    setSelectedMode(mode);
    setHighlightedLevel(null);
    setPageIndex(
      Math.floor((profile.progression[mode].currentLevel - 1) / LEVELS_PER_PAGE),
    );
  };

  const jumpToLevel = (levelNumber: number, highlight: boolean = false) => {
    const clamped = Math.max(1, Math.min(totalLevels, Math.floor(levelNumber)));
    soundService.play('tap');
    setPageIndex(Math.floor((clamped - 1) / LEVELS_PER_PAGE));
    setHighlightedLevel(highlight ? clamped : null);
  };

  const handleJumpSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = Number.parseInt(jumpInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const clamped = Math.max(1, Math.min(totalLevels, parsed));
    if (levelFilter !== 'all') {
      setLevelFilter('all');
    }
    jumpToLevel(clamped, true);
    setJumpInput(String(clamped));
  };

  const playableRangeLabel = playableCount === 1 ? '1' : `1–${playableCount}`;

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Level Selection"
        subtitle={`${totalLevels} Seeded Levels per Mode`}
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10 animate-screen-enter">
        {/* Independent Mode Tabs + Summary */}
        <GlassPanel className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="inline-flex p-1 rounded-2xl bg-white/6 border border-white/10 self-start">
              <button
                type="button"
                onClick={() => handleModeSwitch('water')}
                className={`min-h-[36px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 ${
                  selectedMode === 'water'
                    ? 'btn-glossy-cyan text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Water Sort (500)
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('ball')}
                className={`min-h-[36px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 ${
                  selectedMode === 'ball'
                    ? 'btn-glossy-violet text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Ball Sort (500)
              </button>
            </div>

            <div className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-2 font-mono-num">
              <span>Unlocked: {progression.highestUnlockedLevel} / {totalLevels}</span>
              <span aria-hidden="true">·</span>
              <span>Completed: {summary.completedCount}</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-200">{summary.totalStars} / {summary.maxStars} ★</span>
            </div>
          </div>

          {/* Difficulty Tier Quick Jump + Direct Level Jump */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {DIFFICULTY_RANGES.map((range) => {
                const isInRange =
                  pageStart <= range.maxLevel && pageEnd >= range.minLevel;
                return (
                  <button
                    key={range.id}
                    type="button"
                    data-testid={`difficulty-tier-${range.id}`}
                    aria-pressed={isInRange}
                    onClick={() => jumpToLevel(range.minLevel)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      isInRange
                        ? 'bg-indigo-500/25 border-indigo-400/50 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {range.label}
                  </button>
                );
              })}

              {!currentOnThisPage && (
                <button
                  type="button"
                  onClick={() => jumpToLevel(progression.currentLevel, true)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border border-amber-300/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25 transition-colors whitespace-nowrap cursor-pointer inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  Current: Level {progression.currentLevel}
                </button>
              )}
            </div>

            <form
              onSubmit={handleJumpSubmit}
              className="flex items-center gap-1.5"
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
                onChange={(e) => setJumpInput(e.target.value)}
                placeholder={`Go #1–${totalLevels}`}
                data-testid="level-jump-input"
                className="w-28 min-h-[36px] px-2.5 rounded-xl bg-white/8 border border-white/15 text-xs text-white placeholder-slate-400 font-mono-num focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                type="submit"
                data-testid="level-jump-submit"
                aria-label="Go to entered level"
                className="min-h-[36px] px-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Go</span>
              </button>
            </form>
          </div>
        </GlassPanel>

        {/* Paged 500-Level Grid */}
        <GlassPanel className="p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Levels <span className="font-mono-num">{pageStart}–{pageEnd}</span>
              </h2>
              <p className="text-xs text-slate-300/75 mt-0.5">
                {playableCount < totalLevels
                  ? `Playable ${modeDisplayName} ${playableCount === 1 ? 'level' : 'levels'} ${playableRangeLabel} ready now.`
                  : `All ${totalLevels} ${modeDisplayName} levels ready to play.`}
                {filterMatchInfo && (
                  <span className="ml-2 text-indigo-200/90 font-mono-num">
                    · {filterMatchInfo.totalMatchingCount} matching across {totalLevels}
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 shrink-0">
              <div
                className="inline-flex p-1 rounded-xl bg-white/6 border border-white/10"
                role="group"
                aria-label="Filter levels"
              >
                {LEVEL_FILTER_OPTIONS.map((option) => {
                  const active = levelFilter === option.id;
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
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        active
                          ? 'bg-indigo-500/35 text-white border border-indigo-400/45'
                          : 'text-slate-300 hover:text-white border border-transparent'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundService.play('tap');
                    setPageIndex((p) => Math.max(0, p - 1));
                  }}
                  disabled={pageIndex === 0}
                  aria-label="Previous 50 levels"
                  className="w-11 h-11 rounded-xl glass-panel-subtle hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <span className="font-mono-num text-xs sm:text-sm text-slate-200 px-1">
                  {pageIndex + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundService.play('tap');
                    setPageIndex((p) => Math.min(totalPages - 1, p + 1));
                  }}
                  disabled={pageIndex >= totalPages - 1}
                  aria-label="Next 50 levels"
                  className="w-11 h-11 rounded-xl glass-panel-subtle hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          {displayedLevelNumbers.length === 0 ? (
            <div
              className="py-10 px-4 text-center space-y-3 rounded-2xl bg-white/[0.03] border border-white/10"
              data-testid="level-filter-empty"
            >
              <p className="text-sm text-slate-300">
                {filterMatchInfo && filterMatchInfo.totalMatchingCount === 0
                  ? `No levels in ${modeDisplayName} currently match the `
                  : 'No levels on this page match the '}
                <span className="font-semibold text-white">
                  {LEVEL_FILTER_OPTIONS.find((opt) => opt.id === levelFilter)?.label}
                </span>{' '}
                filter.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {filterMatchInfo &&
                  filterMatchInfo.nearestPageIndex !== null &&
                  filterMatchInfo.firstMatchLevelOnNearestPage !== null && (
                    <button
                      type="button"
                      data-testid="level-filter-jump-match"
                      onClick={() => {
                        soundService.play('tap');
                        setPageIndex(filterMatchInfo.nearestPageIndex!);
                      }}
                      className="min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-sky-500/25 border border-sky-400/50 text-sky-100 hover:bg-sky-500/35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      Jump to Page {filterMatchInfo.nearestPageIndex + 1} (Level{' '}
                      {filterMatchInfo.firstMatchLevelOnNearestPage})
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => {
                    soundService.play('tap');
                    setLevelFilter('all');
                  }}
                  className="min-h-[36px] px-4 py-1.5 rounded-xl text-xs font-semibold bg-indigo-500/25 border border-indigo-400/50 text-white hover:bg-indigo-500/35 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  Show All Levels
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-2.5 sm:gap-3">
              {displayedLevelNumbers.map((num) => {
                const record = getLevelProgress(progression, num);
                const difficulty = getDifficultyForLevel(num);
                const playable = isLevelPlayable(selectedMode, num);
                const canEnter = record.unlocked && playable;
                const isCurrent = num === progression.currentLevel && canEnter;
                const isHighlighted = num === highlightedLevel;

                return (
                  <button
                    key={num}
                    type="button"
                    disabled={!canEnter}
                    onClick={() => {
                      if (canEnter) {
                        soundService.play('tap');
                        onSelectLevel(selectedMode, num);
                      }
                    }}
                    aria-label={
                      !playable
                        ? `${modeDisplayName} Level ${num}, unavailable`
                        : record.unlocked
                          ? `${modeDisplayName} Level ${num}, ${formatDifficultyLabel(difficulty)}, ${isCurrent ? 'current level, ' : ''}unlocked`
                          : `Level ${num}, locked`
                    }
                    className={`relative min-h-[70px] rounded-2xl p-2 flex flex-col items-center justify-center gap-1 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      isCurrent
                        ? selectedMode === 'water'
                          ? 'bg-sky-500/28 hover:bg-sky-500/38 border-sky-300/75 text-white ring-1 ring-sky-300/50 shadow-[0_0_18px_rgba(56,189,248,0.28)] active:scale-[0.97] cursor-pointer'
                          : 'bg-purple-500/28 hover:bg-purple-500/38 border-purple-300/75 text-white ring-1 ring-purple-300/50 shadow-[0_0_18px_rgba(192,132,252,0.28)] active:scale-[0.97] cursor-pointer'
                        : canEnter
                          ? 'bg-indigo-500/20 hover:bg-indigo-500/35 border-indigo-400/40 text-white active:scale-[0.97] cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                          : !playable
                            ? 'bg-slate-900/35 border-slate-400/15 text-slate-400 cursor-not-allowed'
                            : 'bg-white/[0.03] border-white/[0.07] text-slate-500 cursor-not-allowed'
                    } ${isHighlighted ? 'ring-2 ring-amber-300 border-amber-300/80' : ''}`}
                  >
                    <span className="font-mono-num text-sm sm:text-base font-bold">
                      {num}
                    </span>

                    {canEnter ? (
                      <div className="flex items-center gap-0.5" aria-hidden="true">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            className={`w-3 h-3 ${
                              s <= record.stars
                                ? 'text-amber-300 fill-amber-300'
                                : 'text-slate-400/40'
                            }`}
                          />
                        ))}
                      </div>
                    ) : !playable ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300/75">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>Soon</span>
                      </span>
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </GlassPanel>
      </main>
    </div>
  );
};
