import React from 'react';
import { Award, Check, Coins, Sparkles } from 'lucide-react';
import { getLevelMasteryDefinition } from '../../profile/levelMastery';
import {
  LEVEL_MASTERY_TIERS,
  type LevelMasteryCompletionOutcome,
} from '../../types/levelMastery';
import { MASTERY_TIER_META, MasteryTierIcon } from './LevelMasteryBadgeStrip';

interface VictoryMasterySectionProps {
  outcome: LevelMasteryCompletionOutcome;
  reducedMotion?: boolean;
  testIdPrefix: 'water' | 'ball';
}

export const VictoryMasterySection: React.FC<VictoryMasterySectionProps> = ({
  outcome,
  reducedMotion = false,
  testIdPrefix,
}) => {
  if (outcome.skippedUntracked) {
    return null;
  }

  const def = getLevelMasteryDefinition(outcome.mode, outcome.levelNumber);
  const hasNew = outcome.newlyAchievedTiers.length > 0;

  return (
    <div
      data-testid={`${testIdPrefix}-victory-mastery`}
      className={`w-full rounded-2xl border p-3 space-y-2 text-left ${
        hasNew
          ? 'bg-amber-950/35 border-amber-400/35'
          : 'bg-white/[0.035] border-white/12'
      } ${!reducedMotion && hasNew ? 'animate-victory-badge-enter' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-display font-bold text-white">
          <Award className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          <span>Level Mastery</span>
        </span>
        {hasNew ? (
          <span
            role="status"
            data-testid={`${testIdPrefix}-victory-mastery-reward`}
            className="inline-flex items-center gap-2 text-[11px] font-mono-num font-semibold"
          >
            <span className="inline-flex items-center gap-1 text-amber-200">
              <Coins className="w-3 h-3 text-amber-300" aria-hidden="true" />
              +{outcome.coinsAwarded} ready
            </span>
            <span className="inline-flex items-center gap-1 text-sky-200">
              <Sparkles className="w-3 h-3 text-sky-300" aria-hidden="true" />
              +{outcome.xpAwarded} XP
            </span>
          </span>
        ) : (
          <span className="text-[10.5px] font-mono-num text-slate-400">
            Claimable in Mastery
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {LEVEL_MASTERY_TIERS.map((tier) => {
          const res = outcome.tiers[tier];
          const obj = def.objectives[tier];
          const meta = MASTERY_TIER_META[tier];
          const earned = res.alreadyAchieved || res.newlyAchieved;

          return (
            <div
              key={tier}
              title={
                earned
                  ? `${meta.label} earned: ${obj.description}`
                  : `${meta.label} missed: ${res.missedReasons.join(', ') || obj.description}`
              }
              className={`rounded-xl border px-2 py-1.5 text-center space-y-0.5 ${
                res.newlyAchieved
                  ? meta.borderClass
                  : earned
                    ? 'bg-emerald-950/25 border-emerald-400/25'
                    : 'bg-white/[0.02] border-white/10'
              }`}
            >
              <div className="flex items-center justify-center gap-1">
                {res.newlyAchieved ? (
                  <MasteryTierIcon tier={tier} earned className="w-3.5 h-3.5" />
                ) : earned ? (
                  <Check className="w-3 h-3 text-emerald-300 shrink-0" aria-hidden="true" />
                ) : (
                  <MasteryTierIcon tier={tier} earned={false} className="w-3 h-3" />
                )}
                <span
                  className={`text-[11px] font-semibold ${
                    earned ? meta.textClass : 'text-slate-400'
                  }`}
                >
                  {meta.label}
                </span>
              </div>
              <div className="text-[10px] text-slate-300/85 truncate">
                {res.newlyAchieved
                  ? `+${res.coinsAwarded}c ready`
                  : earned
                    ? 'Earned'
                    : obj.shortLabel}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
