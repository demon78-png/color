import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, Lock, Star } from 'lucide-react';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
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
  startLevel: number;
}> = [
  { id: 'beginner', label: 'Beginner (1–20)', startLevel: 1 },
  { id: 'easy', label: 'Easy (21–80)', startLevel: 21 },
  { id: 'medium', label: 'Medium (81–180)', startLevel: 81 },
  { id: 'hard', label: 'Hard (181–320)', startLevel: 181 },
  { id: 'expert', label: 'Expert (321–430)', startLevel: 321 },
  { id: 'master', label: 'Master (431–500)', startLevel: 431 },
];

export const LevelSelectScreen: React.FC<LevelSelectScreenProps> = ({
  profile,
  initialMode,
  onBack,
  onSelectLevel,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode);
  const [pageIndex, setPageIndex] = useState(0);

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

  const handleModeSwitch = (mode: GameMode) => {
    setSelectedMode(mode);
    setPageIndex(0);
  };

  const jumpToDifficultyStart = (startLevel: number) => {
    setPageIndex(Math.floor((startLevel - 1) / LEVELS_PER_PAGE));
  };

  const playableRangeLabel = playableCount === 1 ? '1' : `1–${playableCount}`;

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Level Selection"
        subtitle={`${totalLevels} Seeded Levels Configured per Mode`}
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10">
        {/* Independent Mode Tabs + Summary */}
        <GlassPanel className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="inline-flex p-1 rounded-2xl bg-white/6 border border-white/10 self-start">
              <button
                type="button"
                onClick={() => handleModeSwitch('water')}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  selectedMode === 'ball'
                    ? 'btn-glossy-violet text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Ball Sort (500)
              </button>
            </div>

            <div className="text-xs sm:text-sm text-slate-300 flex flex-wrap items-center gap-2">
              <span>Unlocked: {progression.highestUnlockedLevel} / {totalLevels}</span>
              <span aria-hidden="true">·</span>
              <span>Completed: {summary.completedCount}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{summary.totalStars} / {summary.maxStars} ★</span>
            </div>
          </div>

          {/* Difficulty Tier Quick Jump */}
          <div className="flex flex-wrap gap-2">
            {DIFFICULTY_RANGES.map((range) => {
              const isInRange =
                pageStart <= range.startLevel + 49 && pageEnd >= range.startLevel;
              return (
                <button
                  key={range.id}
                  type="button"
                  onClick={() => jumpToDifficultyStart(range.startLevel)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    isInRange
                      ? 'bg-indigo-500/25 border-indigo-400/50 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {range.label}
                </button>
              );
            })}
          </div>
        </GlassPanel>

        {/* Paged 500-Level Grid */}
        <GlassPanel className="p-4 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Levels <span className="font-mono-num">{pageStart}–{pageEnd}</span>
              </h2>
              <p className="text-xs text-slate-300/75 mt-0.5">
                {playableCount < totalLevels
                  ? `Playable ${modeDisplayName} ${playableCount === 1 ? 'level' : 'levels'} ${playableRangeLabel} ready now. Levels ${playableCount + 1}–${totalLevels} arrive in a later milestone.`
                  : `All ${totalLevels} ${modeDisplayName} levels ready to play.`}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                disabled={pageIndex === 0}
                aria-label="Previous 50 levels"
                className="w-11 h-11 rounded-xl glass-panel-subtle hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="font-mono-num text-xs sm:text-sm text-slate-200 px-1">
                {pageIndex + 1} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                disabled={pageIndex >= totalPages - 1}
                aria-label="Next 50 levels"
                className="w-11 h-11 rounded-xl glass-panel-subtle hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-2.5 sm:gap-3">
            {levelNumbers.map((num) => {
              const record = getLevelProgress(progression, num);
              const difficulty = getDifficultyForLevel(num);
              const playable = isLevelPlayable(selectedMode, num);
              const canEnter = record.unlocked && playable;

              return (
                <button
                  key={num}
                  type="button"
                  disabled={!canEnter}
                  onClick={() => {
                    if (canEnter) {
                      onSelectLevel(selectedMode, num);
                    }
                  }}
                  aria-label={
                    !playable
                      ? `${modeDisplayName} Level ${num}, coming in a later milestone`
                      : record.unlocked
                        ? `${modeDisplayName} Level ${num}, ${formatDifficultyLabel(difficulty)}, unlocked`
                        : `Level ${num}, locked`
                  }
                  className={`min-h-[68px] rounded-2xl p-2 flex flex-col items-center justify-center gap-1 border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    canEnter
                      ? 'bg-indigo-500/20 hover:bg-indigo-500/35 border-indigo-400/40 text-white active:scale-[0.97] cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]'
                      : !playable
                        ? 'bg-slate-900/35 border-slate-400/15 text-slate-400 cursor-not-allowed'
                        : 'bg-white/[0.03] border-white/[0.07] text-slate-500 cursor-not-allowed'
                  }`}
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
        </GlassPanel>
      </main>
    </div>
  );
};
