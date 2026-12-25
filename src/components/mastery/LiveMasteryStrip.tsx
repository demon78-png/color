import React from 'react';
import { Award, Check, X } from 'lucide-react';
import type { LiveMasteryObjectiveStatus } from '../../types/levelMastery';
import { MASTERY_TIER_META } from './LevelMasteryBadgeStrip';

interface LiveMasteryStripProps {
  statuses: LiveMasteryObjectiveStatus[];
  testIdPrefix: 'water' | 'ball';
}

/**
 * Compact, accessible in-game mastery objective strip.
 * Keeps mobile boards uncluttered while showing live Bronze/Silver/Gold eligibility.
 */
export const LiveMasteryStrip: React.FC<LiveMasteryStripProps> = ({
  statuses,
  testIdPrefix,
}) => {
  return (
    <div
      data-testid={`${testIdPrefix}-mastery-strip`}
      aria-label="Level Mastery objectives"
      className="flex flex-wrap items-center justify-center gap-1.5 pt-1.5"
    >
      {statuses.map((st) => {
        const meta = MASTERY_TIER_META[st.tier];
        const statusTone = st.alreadyAchieved
          ? `${meta.badgeClass}`
          : st.stillEligible
            ? 'bg-white/[0.04] border-white/14 text-slate-200'
            : 'bg-rose-950/25 border-rose-400/20 text-slate-400';

        return (
          <span
            key={st.tier}
            data-testid={`${testIdPrefix}-mastery-chip-${st.tier}`}
            data-eligible={st.alreadyAchieved || st.stillEligible ? 'true' : 'false'}
            title={`${meta.label}: ${st.description} (${st.statusText})`}
            aria-label={`${meta.label} mastery: ${st.description}, ${st.statusText}`}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-medium leading-tight ${statusTone}`}
          >
            {st.alreadyAchieved ? (
              <Check className={`w-2.5 h-2.5 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
            ) : st.stillEligible ? (
              <Award className={`w-2.5 h-2.5 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
            ) : (
              <X className="w-2.5 h-2.5 shrink-0 text-rose-300/75" aria-hidden="true" />
            )}
            <span className="font-semibold">{meta.label}</span>
            <span className="text-slate-300/80 hidden sm:inline">· {st.shortLabel}</span>
            {!st.alreadyAchieved && !st.stillEligible && (
              <span className="text-rose-200/80 sr-only sm:not-sr-only">({st.statusText})</span>
            )}
          </span>
        );
      })}
    </div>
  );
};
