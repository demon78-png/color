import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Coins, Lock, Sparkles, Trophy } from 'lucide-react';
import {
  ACHIEVEMENT_DEFINITIONS,
  type AchievementDefinition,
} from '../../achievements/achievementDefinitions';
import { getAchievementXpReward } from '../../profile/playerProgressionService';
import type { PlayerProfile } from '../../types/profile';
import { GlassPanel } from '../shared/GlassPanel';

type StatusFilter = 'all' | 'unlocked' | 'locked';
type CategoryFilter = 'all' | 'water' | 'ball' | 'general';

interface AchievementShowcaseProps {
  profile: PlayerProfile;
  compactHeader?: boolean;
}

function getRarityLabel(def: AchievementDefinition): {
  label: string;
  toneClass: string;
} {
  if (def.rewardCoins >= 400) {
    return { label: 'Legendary', toneClass: 'text-amber-300' };
  }
  if (def.rewardCoins >= 300) {
    return { label: 'Epic', toneClass: 'text-purple-300' };
  }
  if (def.rewardCoins >= 200) {
    return { label: 'Rare', toneClass: 'text-sky-300' };
  }
  return { label: 'Common', toneClass: 'text-slate-300' };
}

function getCategoryLabel(category: AchievementDefinition['category']): string {
  switch (category) {
    case 'water':
      return 'Water Sort';
    case 'ball':
      return 'Ball Sort';
    case 'general':
      return 'Dual & Daily';
  }
}

function formatUnlockDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const AchievementShowcase: React.FC<AchievementShowcaseProps> = ({
  profile,
  compactHeader = false,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  const items = useMemo(() => {
    return ACHIEVEMENT_DEFINITIONS.map((def) => {
      const state = profile.achievements[def.id];
      const progress = Math.min(def.target, Math.max(0, state?.progress ?? 0));
      const unlocked = Boolean(state?.unlocked);
      const unlockedAtIso = state?.unlockedAtIso ?? null;
      const percent = Math.min(
        100,
        Math.round((progress / Math.max(1, def.target)) * 100),
      );
      return {
        def,
        progress,
        unlocked,
        unlockedAtIso,
        percent,
        xpReward: getAchievementXpReward(def.id),
        rarity: getRarityLabel(def),
      };
    });
  }, [profile.achievements]);

  const unlockedCount = items.filter((i) => i.unlocked).length;
  const totalCount = items.length;
  const overallPercent = Math.round((unlockedCount / Math.max(1, totalCount)) * 100);

  const spotlight = useMemo(() => {
    const unlockedItems = items
      .filter((i) => i.unlocked)
      .sort((a, b) => {
        const tA = a.unlockedAtIso ? Date.parse(a.unlockedAtIso) : 0;
        const tB = b.unlockedAtIso ? Date.parse(b.unlockedAtIso) : 0;
        return tB - tA;
      });
    if (unlockedItems.length > 0) {
      return {
        heading: 'Most Recent Unlock',
        item: unlockedItems[0],
        isUnlocked: true,
      };
    }

    const closestLocked = [...items].sort((a, b) => b.percent - a.percent)[0];
    return {
      heading: 'Next Milestone Within Reach',
      item: closestLocked,
      isUnlocked: false,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((entry) => {
      if (statusFilter === 'unlocked' && !entry.unlocked) return false;
      if (statusFilter === 'locked' && entry.unlocked) return false;
      if (categoryFilter !== 'all' && entry.def.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [categoryFilter, items, statusFilter]);

  return (
    <div className="space-y-4">
      {/* Summary Mastery Header */}
      <GlassPanel className={compactHeader ? 'p-4 sm:p-5 space-y-3' : 'p-5 sm:p-6 space-y-3.5'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-300/35 flex items-center justify-center text-amber-300 shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                Achievement Showcase
              </h2>
              <p className="text-xs sm:text-sm text-slate-300/80">
                Milestones unlock automatically across Water Sort, Ball Sort &amp; Daily Challenges
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="font-mono-num text-base sm:text-lg font-bold text-amber-200">
              {unlockedCount} / {totalCount}
            </div>
            <div className="font-mono-num text-xs text-slate-300/75">
              {overallPercent}% complete
            </div>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-indigo-400 transition-[width] duration-300"
            style={{ width: `${overallPercent}%` }}
          />
        </div>
      </GlassPanel>

      {/* Featured / Recent Spotlight */}
      {spotlight.item && (
        <GlassPanel
          subtle
          className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                spotlight.isUnlocked
                  ? 'bg-amber-500/20 border-amber-300/40 text-amber-300'
                  : 'bg-indigo-500/20 border-indigo-400/35 text-indigo-300'
              }`}
            >
              {spotlight.isUnlocked ? (
                <Award className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium text-indigo-200/90">
                {spotlight.heading} ·{' '}
                <span className={spotlight.item.rarity.toneClass}>
                  {spotlight.item.rarity.label}
                </span>
              </div>
              <div className="font-display text-base sm:text-lg font-bold text-white mt-0.5">
                {spotlight.item.def.title}
              </div>
              <p className="text-xs sm:text-sm text-slate-300/80">
                {spotlight.item.def.description}
              </p>
            </div>
          </div>

          <div className="shrink-0 sm:text-right font-mono-num text-xs text-slate-300/85 space-y-0.5">
            <div className="text-amber-200 font-semibold">
              +{spotlight.item.def.rewardCoins} coins · +{spotlight.item.xpReward} XP
            </div>
            <div>
              {spotlight.isUnlocked
                ? formatUnlockDate(spotlight.item.unlockedAtIso) ?? 'Unlocked'
                : `${spotlight.item.progress} / ${spotlight.item.def.target} progress`}
            </div>
          </div>
        </GlassPanel>
      )}

      {/* Interactive Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="group"
          aria-label="Filter achievements by unlock status"
          className="inline-flex flex-wrap gap-1.5"
        >
          {(
            [
              { id: 'all', label: `All (${totalCount})` },
              { id: 'unlocked', label: `Unlocked (${unlockedCount})` },
              { id: 'locked', label: `Locked (${totalCount - unlockedCount})` },
            ] as const
          ).map((btn) => {
            const active = statusFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                aria-pressed={active}
                data-testid={`ach-filter-status-${btn.id}`}
                onClick={() => setStatusFilter(btn.id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                  active
                    ? 'bg-indigo-500/30 border border-indigo-300/45 text-white'
                    : 'bg-white/6 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Filter achievements by game mode"
          className="inline-flex flex-wrap gap-1.5"
        >
          {(
            [
              { id: 'all', label: 'All Modes' },
              { id: 'water', label: 'Water Sort' },
              { id: 'ball', label: 'Ball Sort' },
              { id: 'general', label: 'Dual & Daily' },
            ] as const
          ).map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                data-testid={`ach-filter-category-${cat.id}`}
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                  active
                    ? 'bg-sky-500/25 border border-sky-300/40 text-white'
                    : 'bg-white/6 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Achievement Grid or Useful Empty State */}
      {filteredItems.length === 0 ? (
        <GlassPanel subtle className="p-6 text-center space-y-3" data-testid="ach-empty-state">
          <div className="font-display text-base font-bold text-white">
            No achievements match this filter yet
          </div>
          <p className="text-xs sm:text-sm text-slate-300/80 max-w-md mx-auto">
            {statusFilter === 'unlocked'
              ? 'Complete a Water Sort, Ball Sort, or Daily Challenge milestone to earn your next unlock.'
              : 'All achievements matching this view have already been unlocked.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setCategoryFilter('all');
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            Show All Achievements
          </button>
        </GlassPanel>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
          {filteredItems.map(({ def, progress, percent, unlocked, unlockedAtIso, xpReward, rarity }) => {
            const unlockDate = formatUnlockDate(unlockedAtIso);
            return (
              <GlassPanel
                key={def.id}
                data-testid={`achievement-card-${def.id}`}
                className={`p-4 sm:p-5 flex flex-col justify-between gap-3.5 ${
                  unlocked ? 'border-amber-300/30' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        unlocked
                          ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                          : 'bg-white/6 border-white/10 text-slate-400'
                      }`}
                    >
                      {unlocked ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-300/80 flex flex-wrap items-center gap-1.5">
                        <span className={rarity.toneClass}>{rarity.label}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getCategoryLabel(def.category)}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-white mt-0.5">
                        {def.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300/80 mt-0.5 leading-relaxed">
                        {def.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-1 border-t border-white/8">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={unlocked ? 'text-emerald-300 font-medium' : 'text-slate-300/80'}>
                      {unlocked
                        ? unlockDate
                          ? `Unlocked ${unlockDate}`
                          : 'Unlocked'
                        : 'In Progress'}
                    </span>
                    <span className="font-mono-num text-amber-200 font-semibold inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      +{def.rewardCoins} · +{xpReward} XP
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          unlocked ? 'bg-amber-300' : 'bg-indigo-400'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs text-slate-300/85 shrink-0">
                      {progress} / {def.target}
                    </span>
                  </div>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      )}
    </div>
  );
};
