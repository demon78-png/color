import React, { useMemo, useState } from 'react';
import { Award, ChevronLeft, ChevronRight, Coins, Info, Play, Sparkles } from 'lucide-react';
import { soundService } from '../audio/soundService';
import {
  MASTERY_TIER_META,
  MasteryStatusPill,
} from '../components/mastery/LevelMasteryBadgeStrip';
import { LevelMasteryModal } from '../components/mastery/LevelMasteryModal';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ProgressBar } from '../components/shared/ProgressBar';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import {
  getClaimableMasterySummary,
  getEarnedMasteryTierCount,
  getLevelMasteryDefinition,
  getLevelMasteryRecord,
  getLevelMasterySummary,
} from '../profile/levelMastery';
import { getLevelProgress, getTotalLevelsForMode } from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import {
  LEVEL_MASTERY_REWARDS,
  LEVEL_MASTERY_TIERS,
} from '../types/levelMastery';
import type { PlayerProfile } from '../types/profile';
import { formatDifficultyLabel, formatNumber } from '../utils/format';

interface LevelMasteryScreenProps {
  profile: PlayerProfile;
  initialMode?: GameMode;
  onSelectLevel: (mode: GameMode, levelNumber: number) => void;
  onClaimMastery?: (mode: GameMode, levelNumber: number) => { ok: boolean; coinsAwarded: number; xpAwarded: number };
  onClaimAllMastery?: () => { ok: boolean; claimedCount: number; coinsAwarded: number; xpAwarded: number };
  onBack: () => void;
}

type MasteryFilter = 'all' | 'unlocked' | 'in_progress' | 'mastered';

const LEVELS_PER_PAGE = 24;

const FILTER_OPTIONS: Array<{ id: MasteryFilter; label: string }> = [
  { id: 'all', label: 'All Levels' },
  { id: 'unlocked', label: 'Unlocked' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'mastered', label: '3/3 Gold' },
];

export const LevelMasteryScreen: React.FC<LevelMasteryScreenProps> = ({
  profile,
  initialMode = profile.activeMode,
  onSelectLevel,
  onClaimMastery,
  onClaimAllMastery,
  onBack,
}) => {
  const [selectedMode, setSelectedMode] = useState<GameMode>(initialMode);
  const [filter, setFilter] = useState<MasteryFilter>('all');
  const [pageIndex, setPageIndex] = useState(0);
  const [inspectLevel, setInspectLevel] = useState<number | null>(null);

  const summary = useMemo(() => getLevelMasterySummary(profile), [profile]);
  const claimable = useMemo(() => getClaimableMasterySummary(profile), [profile]);
  const modeSummary = selectedMode === 'water' ? summary.water : summary.ball;
  const totalLevels = getTotalLevelsForMode(selectedMode);
  const progression = profile.progression[selectedMode];

  const matchingLevels = useMemo(() => {
    const out: number[] = [];
    for (let num = 1; num <= totalLevels; num += 1) {
      const rec = getLevelMasteryRecord(profile, selectedMode, num);
      const earned = getEarnedMasteryTierCount(rec);
      const prog = getLevelProgress(progression, num);
      if (filter === 'unlocked' && !prog.unlocked) continue;
      if (filter === 'in_progress' && (earned === 0 || earned === 3)) continue;
      if (filter === 'mastered' && earned !== 3) continue;
      out.push(num);
    }
    return out;
  }, [filter, profile, progression, selectedMode, totalLevels]);

  const totalPages = Math.max(1, Math.ceil(matchingLevels.length / LEVELS_PER_PAGE));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pageLevels = matchingLevels.slice(
    safePageIndex * LEVELS_PER_PAGE,
    (safePageIndex + 1) * LEVELS_PER_PAGE,
  );

  const handleModeChange = (mode: GameMode) => {
    if (mode === selectedMode) return;
    soundService.play('tap');
    setSelectedMode(mode);
    setPageIndex(0);
    setInspectLevel(null);
  };

  const handleFilterChange = (next: MasteryFilter) => {
    if (next === filter) return;
    soundService.play('tap');
    setFilter(next);
    setPageIndex(0);
  };

  return (
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Level Mastery"
        subtitle="Bronze · Silver · Gold objectives across 1,000 levels"
        onBack={onBack}
        coins={profile.coinBalance}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 pb-10 animate-screen-enter">
        {/* Overall Mastery Summary */}
        <GlassPanel className="p-4 sm:p-6 space-y-4" data-testid="mastery-summary-panel">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/16 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                <Award className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  Mastery Progress
                </h2>
                <p className="text-xs sm:text-sm text-slate-300/85">
                  Earn exact-once bonuses per level: Bronze +{LEVEL_MASTERY_REWARDS.bronze.coins}c/{LEVEL_MASTERY_REWARDS.bronze.xp}XP · Silver +{LEVEL_MASTERY_REWARDS.silver.coins}c/{LEVEL_MASTERY_REWARDS.silver.xp}XP · Gold +{LEVEL_MASTERY_REWARDS.gold.coins}c/{LEVEL_MASTERY_REWARDS.gold.xp}XP
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
              <span className="inline-flex items-center gap-1 text-amber-200">
                <Coins className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                {formatNumber(summary.totalCoinsEarned)} earned
              </span>
              <span className="inline-flex items-center gap-1 text-sky-200">
                <Sparkles className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                {formatNumber(summary.totalXpEarned)} XP
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
            {LEVEL_MASTERY_TIERS.map((tier) => {
              const count =
                tier === 'bronze'
                  ? summary.totalBronze
                  : tier === 'silver'
                    ? summary.totalSilver
                    : summary.totalGold;
              const meta = MASTERY_TIER_META[tier];
              return (
                <div
                  key={tier}
                  data-testid={`mastery-total-${tier}`}
                  className={`min-w-0 rounded-2xl border p-3 space-y-1.5 ${meta.borderClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-display text-xs sm:text-sm font-bold whitespace-nowrap ${meta.textClass}`}>
                      {meta.label}
                    </span>
                    <span className="font-mono-num text-xs font-bold text-white whitespace-nowrap shrink-0">
                      {formatNumber(count)} / 1,000
                    </span>
                  </div>
                  <ProgressBar
                    value={count}
                    max={1000}
                    label={`${meta.label} mastery progress`}
                    size="xs"
                    barClassName={
                      tier === 'bronze'
                        ? 'bg-gradient-to-r from-amber-600 to-amber-400'
                        : tier === 'silver'
                          ? 'bg-gradient-to-r from-slate-400 to-slate-100'
                          : 'bg-gradient-to-r from-yellow-500 to-amber-200'
                    }
                  />
                </div>
              );
            })}
          </div>

          {claimable.claimableCount > 0 && onClaimAllMastery && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs sm:text-sm text-amber-100 font-medium">
                {claimable.claimableCount} mastery reward{claimable.claimableCount === 1 ? '' : 's'} ready: +{claimable.claimableCoins} coins · +{claimable.claimableXp} XP
              </span>
              <GameButton
                variant="primary"
                size="sm"
                data-testid="mastery-claim-all-btn"
                onClick={() => {
                  soundService.play('tap');
                  onClaimAllMastery();
                }}
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>Claim All</span>
              </GameButton>
            </div>
          )}
        </GlassPanel>

        {/* Mode Toggle & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-2xl border border-white/12 bg-white/[0.04] p-1 gap-1 self-start">
            {(['water', 'ball'] as const).map((mode) => {
              const active = selectedMode === mode;
              const mSum = mode === 'water' ? summary.water : summary.ball;
              return (
                <button
                  key={mode}
                  type="button"
                  data-testid={`mastery-mode-tab-${mode}`}
                  aria-pressed={active}
                  onClick={() => handleModeChange(mode)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                    active
                      ? mode === 'water'
                        ? 'bg-sky-500/25 text-white border border-sky-400/45'
                        : 'bg-purple-500/25 text-white border border-purple-400/45'
                      : 'text-slate-300 hover:bg-white/[0.07] border border-transparent'
                  }`}
                >
                  {mode === 'water' ? 'Water Sort' : 'Ball Sort'}{' '}
                  <span className="font-mono-num text-[11px] opacity-80">
                    ({mSum.totalTiersEarned}/{mSum.totalTiersPossible})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter mastery levels">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`mastery-filter-${opt.id}`}
                aria-pressed={filter === opt.id}
                onClick={() => handleFilterChange(opt.id)}
                className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                  filter === opt.id
                    ? 'bg-indigo-500/25 border-indigo-400/50 text-white'
                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mode Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300/85 px-0.5 font-mono-num">
          <span>
            Showing {matchingLevels.length} level{matchingLevels.length === 1 ? '' : 's'} ·{' '}
            {modeSummary.levelsFullyMastered} fully mastered (3/3)
          </span>
          <span>
            Page {safePageIndex + 1} of {totalPages}
          </span>
        </div>

        {/* Objective Cards Grid */}
        {pageLevels.length === 0 ? (
          <GlassPanel className="p-8 text-center space-y-3" data-testid="mastery-empty-state">
            <Award className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-white">
              No levels match this filter yet
            </p>
            <p className="text-xs text-slate-300/80 max-w-md mx-auto">
              Replay any unlocked level to earn Bronze, Silver, and Gold mastery tiers. Existing stars and Perfect Badges stay intact.
            </p>
            <GameButton variant="secondary" size="sm" onClick={() => handleFilterChange('all')}>
              Show All Levels
            </GameButton>
          </GlassPanel>
        ) : (
          <div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3"
            data-testid="mastery-levels-grid"
          >
            {pageLevels.map((num) => {
              const def = getLevelMasteryDefinition(selectedMode, num);
              const rec = getLevelMasteryRecord(profile, selectedMode, num);
              const prog = getLevelProgress(progression, num);
              const earnedCount = getEarnedMasteryTierCount(rec);

              return (
                <GlassPanel
                  key={`${selectedMode}-${num}`}
                  subtle
                  className="p-4 flex flex-col justify-between gap-3 border-white/10 hover:border-white/22 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-base font-bold text-white">
                          Level {num}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatDifficultyLabel(def.difficulty)} · Par {def.parMoves} · {prog.stars}★
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-amber-200">
                        {earnedCount}/3
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {LEVEL_MASTERY_TIERS.map((tier) => (
                        <MasteryStatusPill
                          key={tier}
                          tier={tier}
                          earned={rec[tier]}
                          label={`${MASTERY_TIER_META[tier].label}: ${def.objectives[tier].shortLabel}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/[0.07]">
                    <GameButton
                      variant="secondary"
                      size="sm"
                      fullWidth
                      data-testid={`mastery-inspect-${num}`}
                      onClick={() => {
                        soundService.play('tap');
                        setInspectLevel(num);
                      }}
                    >
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>Objectives</span>
                    </GameButton>
                    <GameButton
                      variant={selectedMode === 'water' ? 'cyan' : 'violet'}
                      size="sm"
                      fullWidth
                      disabled={!prog.unlocked}
                      data-testid={`mastery-play-${num}`}
                      onClick={() => {
                        soundService.play('tap');
                        onSelectLevel(selectedMode, num);
                      }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{prog.completed ? 'Replay' : prog.unlocked ? 'Play' : 'Locked'}</span>
                    </GameButton>
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-1">
            <GameButton
              variant="secondary"
              size="sm"
              disabled={safePageIndex === 0}
              onClick={() => {
                soundService.play('tap');
                setPageIndex((p) => Math.max(0, p - 1));
              }}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous</span>
            </GameButton>
            <span className="font-mono-num text-xs text-slate-300">
              {safePageIndex + 1} / {totalPages}
            </span>
            <GameButton
              variant="secondary"
              size="sm"
              disabled={safePageIndex >= totalPages - 1}
              onClick={() => {
                soundService.play('tap');
                setPageIndex((p) => Math.min(totalPages - 1, p + 1));
              }}
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </GameButton>
          </div>
        )}
      </main>

      {inspectLevel !== null && (
        <LevelMasteryModal
          open
          profile={profile}
          mode={selectedMode}
          levelNumber={inspectLevel}
          onPlayLevel={onSelectLevel}
          onClaimMastery={onClaimMastery}
          onClose={() => setInspectLevel(null)}
        />
      )}
    </div>
  );
};
