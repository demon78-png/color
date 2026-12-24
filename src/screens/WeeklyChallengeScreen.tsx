import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  CheckCircle2,
  CircleDot,
  Clock,
  Coins,
  Droplets,
  Gift,
  History,
  RotateCcw,
  Undo2,
  Lightbulb,
  Zap,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { WeeklyChallengeCard } from '../components/weekly/WeeklyChallengeCard';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ProgressBar } from '../components/shared/ProgressBar';
import { StatusBadge } from '../components/shared/StatusBadge';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { useEffectiveReducedMotion } from '../hooks/useEffectiveReducedMotion';
import {
  formatCountdownToWeekReset,
  formatWeekDateRange,
  getLocalWeekStartKey,
  getMsUntilNextLocalWeekReset,
  getWeeklyChallengeStatus,
  type WeeklyAllClearClaimResult,
  type WeeklyObjectiveClaimResult,
} from '../rewards/weeklyChallengeService';
import type { AppScreen, GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface WeeklyChallengeScreenProps {
  profile: PlayerProfile;
  saveConflictDetected?: boolean;
  onClaimObjective: (objectiveId: string) => WeeklyObjectiveClaimResult;
  onClaimAllClear: () => WeeklyAllClearClaimResult;
  onStartMode: (mode: GameMode) => void;
  onNavigate: (screen: AppScreen) => void;
  onBack: () => void;
}

export const WeeklyChallengeScreen: React.FC<WeeklyChallengeScreenProps> = ({
  profile,
  saveConflictDetected = false,
  onClaimObjective,
  onClaimAllClear,
  onStartMode,
  onNavigate,
  onBack,
}) => {
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  const initialStatus = useMemo(
    () =>
      getWeeklyChallengeStatus(profile, new Date(), {
        saveConflictDetected,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [feedback, setFeedback] = useState<{
    tone: 'neutral' | 'success' | 'error';
    message: string;
  }>(() => ({
    tone: initialStatus.allClearClaimed ? 'success' : 'neutral',
    message: initialStatus.allClearClaimed
      ? 'All weekly rewards for this cycle are claimed. New objectives arrive on Monday!'
      : 'Complete weekly objectives across Water Sort and Ball Sort to claim coins, XP, and boosters.',
  }));
  const claimGuardRef = useRef<boolean>(false);
  const reducedMotion = useEffectiveReducedMotion(profile.settings.reducedMotion);

  const nowDate = useMemo(() => new Date(clockTick), [clockTick]);
  const status = useMemo(
    () =>
      getWeeklyChallengeStatus(profile, nowDate, {
        saveConflictDetected,
      }),
    [profile, nowDate, saveConflictDetected],
  );

  // Adaptive countdown timer that also refreshes cleanly on week rollover / tab focus
  useEffect(() => {
    let timerId: number | null = null;
    const activeWeekAtStart = getLocalWeekStartKey(new Date());

    const scheduleNext = () => {
      const now = new Date();
      const remaining = getMsUntilNextLocalWeekReset(now);
      setClockTick(now.getTime());
      const delayMs = remaining <= 60_000 ? 1_000 : 30_000;
      timerId = window.setTimeout(scheduleNext, delayMs);
    };

    const handleRefresh = () => {
      const now = new Date();
      setClockTick(now.getTime());
      if (getLocalWeekStartKey(now) !== activeWeekAtStart) {
        setFeedback({
          tone: 'neutral',
          message: 'A new Weekly Challenge cycle has started. Fresh objectives are ready!',
        });
      }
    };

    scheduleNext();
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleRefresh();
      }
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleClaimObjective = useCallback(
    (objectiveId: string) => {
      if (claimGuardRef.current) return;
      claimGuardRef.current = true;
      try {
        const result = onClaimObjective(objectiveId);
        if (result.ok) {
          soundService.play('reward');
          soundService.pulseHaptic('success');
          setFeedback({
            tone: 'success',
            message: `Claimed +${result.coinsAwarded} coins and +${result.xpAwarded} XP${
              result.leveledUp ? ` · Level ${result.currentLevel} reached!` : '.'
            }`,
          });
        } else {
          soundService.play('invalid');
          soundService.pulseHaptic('error');
          setFeedback({
            tone: 'error',
            message: result.error ?? 'Could not claim that objective reward right now.',
          });
        }
      } finally {
        claimGuardRef.current = false;
      }
    },
    [onClaimObjective],
  );

  const handleClaimAllClear = useCallback(() => {
    if (claimGuardRef.current) return;
    claimGuardRef.current = true;
    try {
      const result = onClaimAllClear();
      if (result.ok) {
        soundService.play('victory');
        soundService.pulseHaptic('success');
        setFeedback({
          tone: 'success',
          message: `All-Clear bonus claimed! +${result.coinsAwarded} coins, +${result.xpAwarded} XP, +1 Hint, and +1 Undo${
            result.leveledUp ? ` · Level ${result.currentLevel} reached!` : '.'
          }`,
        });
      } else {
        soundService.play('invalid');
        soundService.pulseHaptic('error');
        setFeedback({
          tone: 'error',
          message: result.error ?? 'Could not claim the All-Clear bonus right now.',
        });
      }
    } finally {
      claimGuardRef.current = false;
    }
  }, [onClaimAllClear]);

  const countdownLabel = formatCountdownToWeekReset(status.msUntilReset);
  const weekRangeLabel = formatWeekDateRange(status.weekStartKey);
  const blockedByState = saveConflictDetected || status.clockMismatch;

  return (
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Weekly Challenges"
        subtitle={weekRangeLabel}
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pb-8 pt-1 space-y-5 ${
          reducedMotion ? '' : 'animate-screen-enter'
        }`}
        data-testid="weekly-challenge-screen"
      >
        {saveConflictDetected && (
          <GlassPanel
            subtle
            className="p-3.5 sm:p-4 border-amber-400/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-3"
            data-testid="weekly-conflict-banner"
          >
            <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-100 min-w-0 flex-1" role="alert">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Another open tab updated your save. Open Settings to sync your latest progress before claiming weekly rewards.
              </span>
            </div>
            <GameButton
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('settings')}
              className="min-h-[44px] shrink-0"
            >
              Open Settings
            </GameButton>
          </GlassPanel>
        )}

        {status.clockMismatch && (
          <GlassPanel
            subtle
            className="p-3.5 sm:p-4 border-amber-400/40 bg-amber-500/10 flex items-start gap-2.5 text-xs sm:text-sm text-amber-100"
            data-testid="weekly-clock-warning"
          >
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
            <div role="alert" className="space-y-0.5">
              <p className="font-semibold text-white">Device Clock Notice</p>
              <p>
                Your device clock appears earlier than your last saved week. Weekly progress and claims are temporarily paused to protect your rewards.
              </p>
            </div>
          </GlassPanel>
        )}

        {/* Hero Summary & All-Clear Bonus Card */}
        <GlassPanel
          className="p-5 sm:p-6 space-y-5 relative overflow-hidden border-indigo-400/20"
          data-testid="weekly-hero-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-200">
                  <CalendarRange className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{status.title}</span>
                </span>
                <StatusBadge
                  tone={
                    status.allClearClaimed
                      ? 'success'
                      : status.allCompleted
                        ? 'ready'
                        : 'neutral'
                  }
                  icon={status.allClearClaimed ? <CheckCircle2 className="w-3 h-3" /> : undefined}
                >
                  {status.allClearClaimed
                    ? 'Week Cleared'
                    : `${status.completedCount}/${status.totalObjectives} Complete`}
                </StatusBadge>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                {status.allClearClaimed
                  ? 'All Weekly Objectives Complete!'
                  : status.allCompleted
                    ? 'All-Clear Bonus Ready'
                    : 'Earn Extra Rewards Each Week'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300/90 max-w-2xl leading-relaxed">
                Complete 2 Standard and 2 Skill objectives before Monday reset. Each distinct level counts once per clear objective, and only newly earned stars count toward star goals.
              </p>
            </div>

            <div
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-slate-200 font-mono-num glass-panel-subtle px-3 py-2 rounded-xl shrink-0"
              data-testid="weekly-countdown"
              aria-label={`Weekly challenge resets in ${countdownLabel}`}
            >
              <Clock className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Resets in {countdownLabel}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
              <span className="text-slate-200 font-medium">
                Weekly Progress: {status.completedCount} / {status.totalObjectives} objectives
              </span>
              <span className="text-slate-300/85">
                Max weekly: {status.maxWeeklyReward.coins} coins · {status.maxWeeklyReward.xp} XP · {status.maxWeeklyReward.boosterCount} boosters
              </span>
            </div>
            <ProgressBar
              value={status.completedCount}
              max={status.totalObjectives}
              label={`Weekly challenge overall progress: ${status.completedCount} of ${status.totalObjectives} objectives completed`}
              size="md"
              barClassName={
                status.allCompleted
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                  : 'bg-gradient-to-r from-indigo-400 via-sky-400 to-cyan-300'
              }
            />
          </div>

          {/* All-Clear Bonus Strip */}
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              status.allClearClaimed
                ? 'border-emerald-400/30 bg-emerald-500/10'
                : status.canClaimAllClear
                  ? 'border-amber-400/45 bg-amber-500/12'
                  : 'border-white/12 bg-white/[0.04]'
            }`}
            data-testid="weekly-all-clear-card"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                  status.allClearClaimed
                    ? 'bg-emerald-500/20 border-emerald-400/30 text-emerald-300'
                    : status.canClaimAllClear
                      ? 'bg-amber-500/20 border-amber-400/35 text-amber-200'
                      : 'bg-white/[0.06] border-white/12 text-slate-300'
                }`}
              >
                <Gift className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1">
                <h3 className="font-display text-base font-bold text-white">
                  All-Clear Weekly Bonus
                </h3>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono-num">
                  <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                    <Coins className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    +{status.allClearReward.coins} coins
                  </span>
                  <span className="inline-flex items-center gap-1 text-indigo-200 font-semibold">
                    <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    +{status.allClearReward.xp} XP
                  </span>
                  <span className="inline-flex items-center gap-1 text-cyan-200 font-semibold">
                    <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    +{status.allClearReward.boosters.hint ?? 0} Hint
                  </span>
                  <span className="inline-flex items-center gap-1 text-purple-200 font-semibold">
                    <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    +{status.allClearReward.boosters.undo ?? 0} Undo
                  </span>
                </div>
              </div>
            </div>

            {status.allClearClaimed ? (
              <GameButton
                variant="secondary"
                size="md"
                disabled
                data-testid="weekly-claim-all-clear"
                aria-label="All-Clear weekly bonus claimed"
                className="min-h-[44px] shrink-0 opacity-85"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>Bonus Claimed</span>
              </GameButton>
            ) : (
              <GameButton
                variant={status.canClaimAllClear ? 'primary' : 'secondary'}
                size="md"
                disabled={!status.canClaimAllClear}
                data-testid="weekly-claim-all-clear"
                aria-label={
                  status.canClaimAllClear
                    ? 'Claim All-Clear bonus: 150 coins, 200 XP, 1 Hint, and 1 Undo'
                    : `Complete all 4 objectives to unlock All-Clear bonus (${status.completedCount} of 4 done)`
                }
                onClick={handleClaimAllClear}
                className="min-h-[44px] shrink-0"
              >
                <span>
                  {status.canClaimAllClear
                    ? 'Claim All-Clear Bonus'
                    : status.allCompleted && blockedByState
                      ? 'Bonus Paused'
                      : `${status.completedCount}/${status.totalObjectives} Objectives`}
                </span>
              </GameButton>
            )}
          </div>
        </GlassPanel>

        {/* Live Status Announcement */}
        <p
          role="status"
          aria-live="polite"
          data-testid="weekly-feedback-status"
          className={`text-xs sm:text-sm rounded-2xl px-4 py-2.5 border leading-snug ${
            feedback.tone === 'success'
              ? 'bg-emerald-500/12 border-emerald-400/30 text-emerald-100'
              : feedback.tone === 'error'
                ? 'bg-rose-500/12 border-rose-400/30 text-rose-100'
                : 'glass-panel-subtle text-slate-200/90'
          }`}
        >
          {feedback.message}
        </p>

        {/* 4 Objectives Grid (2 Standard + 2 Skill) */}
        <section aria-labelledby="weekly-objectives-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="weekly-objectives-heading"
              className="font-display text-lg sm:text-xl font-bold text-white"
            >
              This Week’s Objectives
            </h2>
            <span className="text-xs text-slate-300/80 font-mono-num">
              {status.claimedCount} / {status.totalObjectives} rewards claimed
            </span>
          </div>

          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
            data-testid="weekly-objectives-grid"
          >
            {status.objectives.map((item, index) => (
              <WeeklyChallengeCard
                key={item.definition.id}
                item={item}
                blockedByState={blockedByState}
                onClaim={handleClaimObjective}
                animationIndex={index}
                reducedMotion={reducedMotion}
              />
            ))}
          </div>
        </section>

        {/* Quick Play Links */}
        <GlassPanel subtle className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-bold text-white">
              Jump Into a Mode
            </h2>
            <p className="text-xs text-slate-300/85">
              Play Water Sort or Ball Sort levels to advance this week’s objectives.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <GameButton
              variant="cyan"
              size="sm"
              data-testid="weekly-play-water"
              onClick={() => onStartMode('water')}
              className="min-h-[44px]"
            >
              <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Play Water Sort</span>
            </GameButton>
            <GameButton
              variant="violet"
              size="sm"
              data-testid="weekly-play-ball"
              onClick={() => onStartMode('ball')}
              className="min-h-[44px]"
            >
              <CircleDot className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Play Ball Sort</span>
            </GameButton>
            <GameButton
              variant="secondary"
              size="sm"
              data-testid="weekly-open-daily"
              onClick={() => onNavigate('daily_challenge')}
              className="min-h-[44px]"
            >
              <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Daily Challenge</span>
            </GameButton>
          </div>
        </GlassPanel>

        {/* Past Weeks History */}
        {status.recentWeeks.length > 0 && (
          <GlassPanel subtle className="p-4 sm:p-5 space-y-3" data-testid="weekly-history-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-white">
                  Recent Weeks
                </h2>
              </div>
              <span className="text-xs font-mono-num text-slate-300/80">
                {status.completedWeeksCount} all-clear{status.completedWeeksCount === 1 ? '' : 's'} lifetime
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {status.recentWeeks.map((week) => (
                <div
                  key={week.weekStartKey}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {formatWeekDateRange(week.weekStartKey)}
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-300/80">
                      {week.completedObjectives}/{week.totalObjectives} complete
                    </div>
                  </div>
                  {week.allClearClaimed ? (
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-300 shrink-0"
                      aria-label="All-Clear claimed"
                    />
                  ) : (
                    <RotateCcw
                      className="w-3.5 h-3.5 text-slate-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </div>
              ))}
            </div>
          </GlassPanel>
        )}
      </main>
    </div>
  );
};
