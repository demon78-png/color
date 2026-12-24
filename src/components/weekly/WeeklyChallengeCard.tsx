import React from 'react';
import {
  CheckCircle2,
  CircleDot,
  Coins,
  Droplets,
  Layers,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { WeeklyObjectiveStatus } from '../../rewards/weeklyChallengeService';
import { GameButton } from '../shared/GameButton';
import { GlassPanel } from '../shared/GlassPanel';
import { ProgressBar } from '../shared/ProgressBar';
import { StatusBadge } from '../shared/StatusBadge';

interface WeeklyChallengeCardProps {
  item: WeeklyObjectiveStatus;
  blockedByState: boolean;
  onClaim: (objectiveId: string) => void;
  animationIndex?: number;
  reducedMotion?: boolean;
}

function getModeScopeLabel(modeScope: WeeklyObjectiveStatus['definition']['modeScope']): {
  label: string;
  Icon: React.FC<{ className?: string }>;
  toneClass: string;
} {
  if (modeScope === 'water') {
    return { label: 'Water Sort', Icon: Droplets, toneClass: 'text-sky-300' };
  }
  if (modeScope === 'ball') {
    return { label: 'Ball Sort', Icon: CircleDot, toneClass: 'text-purple-300' };
  }
  return { label: 'Water & Ball', Icon: Layers, toneClass: 'text-indigo-200' };
}

export const WeeklyChallengeCard: React.FC<WeeklyChallengeCardProps> = ({
  item,
  blockedByState,
  onClaim,
  animationIndex = 0,
  reducedMotion = false,
}) => {
  const { definition, progress, target, completed, claimed, canClaim, percentComplete } = item;
  const isSkill = definition.tier === 'skill';
  const modeInfo = getModeScopeLabel(definition.modeScope);
  const ModeIcon = modeInfo.Icon;

  const badgeTone = claimed
    ? 'success'
    : canClaim
      ? 'ready'
      : completed && blockedByState
        ? 'warning'
        : 'neutral';

  const badgeLabel = claimed
    ? 'Claimed'
    : canClaim
      ? 'Ready to Claim'
      : completed && blockedByState
        ? 'Paused'
        : `${percentComplete}%`;

  const delaySlot = Math.min(3, Math.max(0, animationIndex));
  const entranceClass = reducedMotion
    ? ''
    : `weekly-card-enter weekly-card-delay-${delaySlot}`;
  const hoverMotionClass = reducedMotion
    ? ''
    : canClaim
      ? 'weekly-card-sheen hover:-translate-y-1'
      : 'weekly-card-sheen hover:-translate-y-0.5';

  const cardToneClass = claimed
    ? 'weekly-card-tone-claimed bg-emerald-500/[0.04] hover:bg-emerald-500/[0.07]'
    : canClaim
      ? 'weekly-card-tone-ready bg-amber-500/[0.06] hover:bg-amber-500/[0.1]'
      : isSkill
        ? 'weekly-card-tone-skill hover:bg-violet-500/[0.05]'
        : 'weekly-card-tone-standard hover:bg-sky-500/[0.04]';

  return (
    <GlassPanel
      subtle
      className={`group p-4 sm:p-5 flex flex-col justify-between gap-4 border transition-[transform,translate,border-color,background-color,box-shadow] duration-300 ease-out ${entranceClass} ${hoverMotionClass} ${cardToneClass}`}
      data-testid={`weekly-objective-${definition.slotKey}`}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span
              className={`inline-flex items-center gap-1 ${
                isSkill ? 'text-violet-300' : 'text-sky-200'
              }`}
            >
              {isSkill ? (
                <ShieldCheck
                  className={`w-3.5 h-3.5 shrink-0 ${
                    reducedMotion ? '' : 'transition-transform duration-200 ease-out group-hover:scale-110'
                  }`}
                  aria-hidden="true"
                />
              ) : (
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${
                    reducedMotion ? '' : 'transition-transform duration-200 ease-out group-hover:scale-110'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span>{isSkill ? 'Skill' : 'Standard'}</span>
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className={`inline-flex items-center gap-1 ${modeInfo.toneClass}`}>
              <ModeIcon
                className={`w-3.5 h-3.5 shrink-0 ${
                  reducedMotion ? '' : 'transition-transform duration-200 ease-out group-hover:scale-110'
                }`}
                aria-hidden="true"
              />
              <span>{modeInfo.label}</span>
            </span>
          </div>

          <StatusBadge
            tone={badgeTone}
            icon={claimed ? <CheckCircle2 className="w-3 h-3" /> : undefined}
          >
            {badgeLabel}
          </StatusBadge>
        </div>

        <div className="space-y-1">
          <h3 className="font-display text-base sm:text-lg font-bold text-white leading-snug">
            {definition.title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
            {definition.description}
          </p>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs font-mono-num">
            <span className="text-slate-300">Progress</span>
            <span className={completed ? 'text-emerald-300 font-semibold' : 'text-white'}>
              {progress} / {target}
            </span>
          </div>
          <ProgressBar
            value={progress}
            max={target}
            label={`${definition.title} progress: ${progress} of ${target}`}
            size="sm"
            barClassName={
              claimed
                ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                : completed
                  ? 'bg-gradient-to-r from-amber-400 to-yellow-300'
                  : isSkill
                    ? 'bg-gradient-to-r from-violet-400 to-fuchsia-400'
                    : 'bg-gradient-to-r from-sky-400 to-cyan-300'
            }
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/[0.08]">
        <div
          className="flex items-center gap-3 text-xs font-mono-num"
          aria-label={`Reward: ${definition.rewardCoins} coins and ${definition.rewardXp} XP`}
        >
          <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
            <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            +{definition.rewardCoins}
          </span>
          <span className="inline-flex items-center gap-1 text-indigo-200 font-semibold">
            <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            +{definition.rewardXp} XP
          </span>
        </div>

        {claimed ? (
          <GameButton
            variant="secondary"
            size="sm"
            disabled
            aria-label={`${definition.title} reward claimed`}
            data-testid={`weekly-claim-${definition.slotKey}`}
            className="min-h-[44px] opacity-80"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>Claimed</span>
          </GameButton>
        ) : (
          <GameButton
            variant={canClaim ? 'primary' : 'secondary'}
            size="sm"
            disabled={!canClaim}
            aria-label={
              canClaim
                ? `Claim ${definition.rewardCoins} coins and ${definition.rewardXp} XP for ${definition.title}`
                : completed && blockedByState
                  ? `Claim paused for ${definition.title} until save warning is resolved`
                  : `${definition.title} in progress: ${progress} of ${target}`
            }
            data-testid={`weekly-claim-${definition.slotKey}`}
            onClick={() => onClaim(definition.id)}
            className="min-h-[44px]"
          >
            <span>
              {canClaim
                ? 'Claim Reward'
                : completed && blockedByState
                  ? 'Claim Paused'
                  : 'In Progress'}
            </span>
          </GameButton>
        )}
      </div>
    </GlassPanel>
  );
};
