import React from 'react';
import { Award, Check, Lock } from 'lucide-react';
import { LEVEL_MASTERY_TIERS, type LevelMasteryTier } from '../../types/levelMastery';

export const MASTERY_TIER_META: Readonly<
  Record<
    LevelMasteryTier,
    {
      label: string;
      dotClass: string;
      emptyDotClass: string;
      badgeClass: string;
      textClass: string;
      iconClass: string;
      borderClass: string;
    }
  >
> = {
  bronze: {
    label: 'Bronze',
    dotClass: 'bg-amber-600 border-amber-300/80 shadow-[0_0_6px_rgba(217,119,6,0.45)]',
    emptyDotClass: 'bg-white/[0.06] border-white/20',
    badgeClass: 'bg-amber-700/25 border-amber-500/45 text-amber-200',
    textClass: 'text-amber-300',
    iconClass: 'text-amber-400',
    borderClass: 'border-amber-500/35 bg-amber-950/35',
  },
  silver: {
    label: 'Silver',
    dotClass: 'bg-slate-200 border-white shadow-[0_0_6px_rgba(226,232,240,0.45)]',
    emptyDotClass: 'bg-white/[0.06] border-white/20',
    badgeClass: 'bg-slate-400/20 border-slate-300/45 text-slate-100',
    textClass: 'text-slate-200',
    iconClass: 'text-slate-200',
    borderClass: 'border-slate-300/35 bg-slate-800/40',
  },
  gold: {
    label: 'Gold',
    dotClass: 'bg-yellow-400 border-yellow-100 shadow-[0_0_7px_rgba(250,204,21,0.55)]',
    emptyDotClass: 'bg-white/[0.06] border-white/20',
    badgeClass: 'bg-yellow-500/22 border-yellow-300/55 text-yellow-100',
    textClass: 'text-yellow-300',
    iconClass: 'text-yellow-300',
    borderClass: 'border-yellow-400/40 bg-yellow-950/35',
  },
};

interface LevelMasteryDotsProps {
  bronze: boolean;
  silver: boolean;
  gold: boolean;
  size?: 'xs' | 'sm';
}

export const LevelMasteryDots: React.FC<LevelMasteryDotsProps> = ({
  bronze,
  silver,
  gold,
  size = 'xs',
}) => {
  const earned = { bronze, silver, gold };
  const dim = size === 'xs' ? 'w-1.5 h-1.5' : 'w-2.5 h-2.5';

  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {LEVEL_MASTERY_TIERS.map((tier) => (
        <span
          key={tier}
          className={`${dim} rounded-full border ${
            earned[tier]
              ? MASTERY_TIER_META[tier].dotClass
              : MASTERY_TIER_META[tier].emptyDotClass
          }`}
        />
      ))}
    </span>
  );
};

interface MasteryTierIconProps {
  tier: LevelMasteryTier;
  earned: boolean;
  className?: string;
}

export const MasteryTierIcon: React.FC<MasteryTierIconProps> = ({
  tier,
  earned,
  className = 'w-4 h-4',
}) => {
  if (!earned) {
    return <Lock className={`${className} text-slate-400 shrink-0`} aria-hidden="true" />;
  }
  return (
    <Award
      className={`${className} ${MASTERY_TIER_META[tier].iconClass} shrink-0`}
      aria-hidden="true"
    />
  );
};

export const MasteryStatusPill: React.FC<{
  tier: LevelMasteryTier;
  earned: boolean;
  label?: string;
}> = ({ tier, earned, label }) => {
  const meta = MASTERY_TIER_META[tier];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${
        earned
          ? meta.badgeClass
          : 'bg-white/[0.04] border-white/12 text-slate-300/80'
      }`}
    >
      {earned ? (
        <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
      ) : (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.emptyDotClass}`}
          aria-hidden="true"
        />
      )}
      <span>{label ?? meta.label}</span>
    </span>
  );
};
