import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDot,
  Clock,
  Coins,
  Droplets,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { GameButton } from '../shared/GameButton';
import { GlassPanel } from '../shared/GlassPanel';
import { ProgressBar } from '../shared/ProgressBar';
import { StatusBadge } from '../shared/StatusBadge';
import {
  formatCountdownToMidnight,
  parseLocalDateKeyAtNoon,
  type DailyChallengeBoardDefinition,
  type DailyChallengeBoardProgress,
  type DailyChallengeStatus,
} from '../../rewards/dailyChallengeService';

interface DailyChallengeDashboardProps {
  dailyDef: DailyChallengeBoardDefinition;
  status: DailyChallengeStatus;
  boardProgress: DailyChallengeBoardProgress;
  activeMoves: number;
  hasActiveRun: boolean;
  msUntilMidnight: number;
  saveConflictDetected: boolean;
  statusNote: string;
  onStartOrContinue: () => void;
  onRequestRestart?: () => void;
  onOpenSettings: () => void;
  onOpenWeeklyChallenges?: () => void;
  onBack: () => void;
}

function formatReadableDate(dateKey: string): string {
  const date = parseLocalDateKeyAtNoon(dateKey);
  if (!date) return dateKey;
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDifficultyLabel(difficulty: string): string {
  if (!difficulty) return 'Medium';
  return difficulty
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export const DailyChallengeDashboard: React.FC<DailyChallengeDashboardProps> = ({
  dailyDef,
  status,
  boardProgress,
  activeMoves,
  hasActiveRun,
  msUntilMidnight,
  saveConflictDetected,
  statusNote,
  onStartOrContinue,
  onRequestRestart,
  onOpenSettings,
  onOpenWeeklyChallenges,
  onBack,
}) => {
  const isWater = dailyDef.mode === 'water';
  const ModeIcon = isWater ? Droplets : CircleDot;
  const countdownLabel = formatCountdownToMidnight(msUntilMidnight);
  const weekly = status.streakAchievement;

  const ctaLabel = status.completedToday
    ? 'Replay for Practice'
    : hasActiveRun
      ? `Continue Run (${activeMoves} ${activeMoves === 1 ? 'move' : 'moves'})`
      : 'Start Challenge';

  const streakGuidance = (() => {
    if (status.clockMismatch) {
      return {
        tone: 'warning' as const,
        icon: AlertTriangle,
        text: `Your device date is earlier than your last completed challenge (${status.lastCompletedDateKey}). Restore the correct date to protect your ${status.streakCount}d streak and claim future rewards.`,
      };
    }
    if (status.streakState === 'completed_today') {
      return {
        tone: 'ready' as const,
        icon: CheckCircle2,
        text: `Today is locked in! Come back in ${countdownLabel} for tomorrow's ${status.upcomingDays[0]?.mode === 'water' ? 'Water Sort' : 'Ball Sort'} puzzle.`,
      };
    }
    if (status.streakState === 'active_at_risk') {
      return {
        tone: 'warning' as const,
        icon: Flame,
        text: `Keep your ${status.streakCount}d streak alive — solve today's puzzle before midnight to reach ${status.streakCount + 1}d.`,
      };
    }
    if (status.streakState === 'reset_after_gap') {
      return {
        tone: 'neutral' as const,
        icon: Calendar,
        text:
          status.bestStreak > 0
            ? `Missed a day? Your current streak resets to 0, while your best streak of ${status.bestStreak}d is safely preserved.`
            : 'Start a fresh streak by completing today’s Daily Challenge.',
      };
    }
    return {
      tone: 'accent' as const,
      icon: Sparkles,
      text: `Solve one Daily Challenge each day to build a streak and unlock ${weekly.title} (+${weekly.rewardCoins} coins & +${weekly.rewardXp} XP).`,
    };
  })();

  const GuidanceIcon = streakGuidance.icon;

  return (
    <main className="flex-1 w-full max-w-4xl mx-auto px-3 sm:px-6 pb-6 pt-1.5 sm:pt-2.5 flex flex-col gap-3 animate-screen-enter">
      {/* Conflict / Clock alerts */}
      {saveConflictDetected && (
        <GlassPanel
          subtle
          className="px-4 py-3 border-amber-400/40 bg-amber-500/12 flex flex-wrap items-center justify-between gap-2.5"
          data-testid="daily-save-conflict-banner"
        >
          <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-100 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              Another tab updated your save. Sync in Settings before claiming today&apos;s reward.
            </span>
          </div>
          <GameButton
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            onClick={onOpenSettings}
          >
            Open Settings
          </GameButton>
        </GlassPanel>
      )}

      {/* Hero Today's Challenge Card */}
      <GlassPanel
        className={`relative overflow-hidden p-4 sm:p-5 space-y-3 sm:space-y-3.5 border ${
          isWater ? 'border-sky-400/25' : 'border-purple-400/25'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full"
          style={{
            background: isWater
              ? 'radial-gradient(closest-side, rgba(56, 189, 248, 0.22), transparent 74%)'
              : 'radial-gradient(closest-side, rgba(192, 132, 252, 0.22), transparent 74%)',
          }}
        />

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={isWater ? 'success' : 'accent'}
              icon={<ModeIcon className="w-3.5 h-3.5" />}
            >
              {isWater ? 'Water Sort' : 'Ball Sort'}
            </StatusBadge>
            <StatusBadge tone="neutral">
              {formatDifficultyLabel(dailyDef.difficulty)}
            </StatusBadge>
            {status.completedToday ? (
              <StatusBadge tone="ready" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                Completed Today
              </StatusBadge>
            ) : hasActiveRun ? (
              <StatusBadge tone="warning" icon={<Play className="w-3 h-3" />}>
                In Progress
              </StatusBadge>
            ) : null}
          </div>

          <div
            className="inline-flex items-center gap-1.5 text-xs text-slate-300/90 font-mono-num"
            data-testid="daily-countdown"
            aria-label={`Next daily challenge in ${countdownLabel}`}
          >
            <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Next in {countdownLabel}</span>
          </div>
        </div>

        <div className="relative space-y-1.5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-300/80">
            {formatReadableDate(dailyDef.dateKey)}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
            {status.completedToday
              ? 'Today’s Challenge Complete'
              : hasActiveRun
                ? 'Resume Today’s Puzzle'
                : 'Today’s Daily Challenge'}
          </h2>
          <p className="text-sm text-slate-300/90 leading-relaxed max-w-2xl">
            {isWater
              ? `Pour matching colors together until every bottle holds a single liquid. Stay under par (${dailyDef.parMoves} moves) for a 3-star pace.`
              : `Group identical spheres into matching tubes. Finish within par (${dailyDef.parMoves} moves) for a 3-star pace.`}
          </p>
        </div>

        {/* Concise board specs */}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
          <div className="glass-panel-subtle rounded-xl px-3 py-2">
            <div className="text-[11px] text-slate-400">Colors</div>
            <div className="font-mono-num text-sm sm:text-base font-bold text-white">
              {dailyDef.colorCount}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-xl px-3 py-2">
            <div className="text-[11px] text-slate-400">
              {isWater ? 'Bottles' : 'Tubes'}
            </div>
            <div className="font-mono-num text-sm sm:text-base font-bold text-white">
              {dailyDef.containerCount}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-xl px-3 py-2">
            <div className="text-[11px] text-slate-400">Par Moves</div>
            <div className="font-mono-num text-sm sm:text-base font-bold text-white">
              {dailyDef.parMoves}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-xl px-3 py-2 min-w-0">
            <div className="text-[11px] text-slate-400">Seed</div>
            <div className="font-mono-num text-xs sm:text-sm font-semibold text-slate-200 truncate">
              {dailyDef.seed}
            </div>
          </div>
        </div>

        {/* Active run progress preview OR completed summary */}
        {status.completedToday ? (
          <div
            className="relative rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2"
            data-testid="daily-completed-banner"
          >
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-100">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
              <span>
                Reward claimed (+{status.rewardCoins} coins &amp; +{status.xpReward} XP). Replaying is free for practice and grants no duplicate rewards.
              </span>
            </div>
          </div>
        ) : hasActiveRun ? (
          <div
            className="relative rounded-2xl border border-amber-400/25 bg-white/[0.04] px-3.5 py-3 space-y-2"
            data-testid="daily-active-progress-card"
          >
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="font-semibold text-white">
                Progress: {boardProgress.completedContainers} / {boardProgress.totalColorContainers} sorted
              </span>
              <span className="font-mono-num text-amber-200">
                {boardProgress.percentComplete}% · {activeMoves} {activeMoves === 1 ? 'move' : 'moves'}
              </span>
            </div>
            <ProgressBar
              value={boardProgress.completedContainers}
              max={boardProgress.totalColorContainers}
              label="Daily challenge sorting progress"
              size="sm"
              barClassName={
                isWater
                  ? 'bg-gradient-to-r from-sky-400 to-cyan-300'
                  : 'bg-gradient-to-r from-purple-400 to-indigo-300'
              }
            />
          </div>
        ) : null}

        {/* Primary CTA row */}
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-2.5 pt-0.5">
          <GameButton
            variant={status.completedToday ? 'secondary' : isWater ? 'cyan' : 'violet'}
            className="sm:flex-1 text-sm sm:text-base py-3"
            onClick={onStartOrContinue}
            data-testid="daily-start-btn"
          >
            {status.completedToday ? (
              <RotateCcw className="w-4 h-4 shrink-0" />
            ) : (
              <Play className="w-4 h-4 shrink-0" />
            )}
            <span>{ctaLabel}</span>
          </GameButton>

          {hasActiveRun && !status.completedToday && onRequestRestart && (
            <GameButton
              variant="ghost"
              className="text-xs sm:text-sm py-2.5 sm:px-4"
              onClick={onRequestRestart}
              data-testid="daily-dashboard-restart-btn"
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span>Restart</span>
            </GameButton>
          )}

          <GameButton
            variant="ghost"
            className="text-xs sm:text-sm py-2.5 sm:px-4"
            onClick={onBack}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Menu</span>
          </GameButton>
        </div>

        <p
          role="status"
          aria-live="polite"
          data-testid="daily-status-note"
          className="relative text-xs text-slate-300/80 leading-snug"
        >
          {statusNote}
        </p>
      </GlassPanel>

      {/* Rewards Preview Card */}
      <GlassPanel subtle className="p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="font-display text-sm sm:text-base font-bold text-white">
              {status.completedToday ? 'Today’s Rewards (Claimed)' : 'Today’s Rewards'}
            </h3>
          </div>
          <span className="text-[11px] text-slate-400">
            Once per calendar day
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div
            className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
              status.completedToday
                ? 'bg-emerald-500/10 border-emerald-400/25'
                : 'bg-amber-500/10 border-amber-400/25'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Coins className="w-4 h-4 text-amber-300 shrink-0" />
              <div>
                <div className="text-[11px] text-slate-300/85">Coins</div>
                <div className="font-mono-num text-sm font-bold text-amber-200">
                  +{status.rewardCoins}
                </div>
              </div>
            </div>
            {status.completedToday && (
              <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-label="Claimed" />
            )}
          </div>

          <div
            className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 ${
              status.completedToday
                ? 'bg-emerald-500/10 border-emerald-400/25'
                : 'bg-indigo-500/10 border-indigo-400/25'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Zap className="w-4 h-4 text-indigo-300 shrink-0" />
              <div>
                <div className="text-[11px] text-slate-300/85">Profile XP</div>
                <div className="font-mono-num text-sm font-bold text-indigo-100">
                  +{status.xpReward} XP
                </div>
              </div>
            </div>
            {status.completedToday && (
              <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-label="Claimed" />
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 min-w-0 truncate">
                <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">{weekly.title}</span>
              </span>
              <span className="font-mono-num text-[11px] text-slate-200 shrink-0">
                {weekly.unlocked ? 'Unlocked' : `${weekly.progress}/${weekly.target}`}
              </span>
            </div>
            <ProgressBar
              value={weekly.progress}
              max={weekly.target}
              label={`${weekly.title} achievement progress`}
              size="xs"
              barClassName={
                weekly.unlocked
                  ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                  : 'bg-gradient-to-r from-amber-400 to-orange-300'
              }
            />
            <div className="text-[10.5px] text-slate-400 font-mono-num">
              Bonus: +{weekly.rewardCoins} coins · +{weekly.rewardXp} XP
            </div>
          </div>
        </div>
      </GlassPanel>

      {/* Streak & 7-Day Progress + Upcoming Preview */}
      <GlassPanel subtle className="p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="font-display text-sm sm:text-base font-bold text-white">
              Streak &amp; Weekly Progress
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
            <span
              className="inline-flex items-center gap-1 text-amber-200 font-semibold"
              data-testid="daily-streak-count"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              {status.streakCount}d Streak
            </span>
            <span className="text-slate-300">
              Best <strong className="text-white">{status.bestStreak}d</strong>
            </span>
            <span className="text-slate-300">
              Total <strong className="text-white">{status.totalCompleted}</strong>
            </span>
          </div>
        </div>

        {/* Streak guidance */}
        <div
          className={`rounded-xl border px-3 py-2 flex items-start gap-2 text-xs leading-relaxed ${
            streakGuidance.tone === 'warning'
              ? 'border-amber-400/30 bg-amber-500/10 text-amber-100'
              : streakGuidance.tone === 'ready'
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : streakGuidance.tone === 'accent'
                  ? 'border-indigo-400/25 bg-indigo-500/10 text-indigo-100'
                  : 'border-white/10 bg-white/[0.04] text-slate-200'
          }`}
          data-testid="daily-streak-guidance"
        >
          <GuidanceIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{streakGuidance.text}</span>
        </div>

        {/* 7-Day History Ribbon */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-400">
            Last 7 Days
          </div>
          <div
            className="grid grid-cols-7 gap-1 sm:gap-2"
            data-testid="daily-calendar-strip"
          >
            {status.recentDays.map((day) => {
              const DayIcon = day.mode === 'water' ? Droplets : CircleDot;
              return (
                <div
                  key={day.dateKey}
                  aria-label={`${day.weekdayShort} ${day.dayOfMonth}: ${
                    day.completed
                      ? 'Completed'
                      : day.isToday
                        ? 'Today'
                        : day.missed
                          ? 'Missed'
                          : 'Not played'
                  }, ${day.mode === 'water' ? 'Water Sort' : 'Ball Sort'}`}
                  className={`rounded-xl py-2 px-0.5 sm:px-1.5 flex flex-col items-center justify-center border text-center transition-colors ${
                    day.completed
                      ? 'bg-emerald-500/18 border-emerald-400/40 text-emerald-100'
                      : day.isToday
                        ? 'bg-amber-500/15 border-amber-300/50 text-amber-100'
                        : day.missed
                          ? 'bg-rose-500/[0.06] border-rose-400/20 text-slate-400'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  <span className="text-[9.5px] sm:text-[10px] leading-none">
                    {day.isToday ? 'Today' : day.weekdayShort}
                  </span>
                  <span className="font-mono-num text-xs sm:text-sm font-bold mt-1">
                    {day.dayOfMonth}
                  </span>
                  <span className="mt-1 flex items-center justify-center">
                    {day.completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                    ) : (
                      <DayIcon
                        className={`w-3.5 h-3.5 ${
                          day.mode === 'water'
                            ? 'text-sky-300/80'
                            : 'text-purple-300/80'
                        }`}
                      />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Upcoming 3-Day Schedule Preview */}
        {status.upcomingDays.length > 0 && (
          <div className="space-y-1.5 pt-1 border-t border-white/[0.07]">
            <div className="text-[11px] font-medium text-slate-400">
              Coming Up
            </div>
            <div
              className="grid grid-cols-3 gap-1.5 sm:gap-2"
              data-testid="daily-upcoming-days"
            >
              {status.upcomingDays.map((day) => {
                const UpcomingIcon = day.mode === 'water' ? Droplets : CircleDot;
                return (
                  <div
                    key={day.dateKey}
                    className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-2 sm:px-3 py-2 flex items-center justify-between gap-1.5 min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-slate-400 truncate">
                        {day.daysAhead === 1 ? 'Tomorrow' : `${day.weekdayShort} ${day.dayOfMonth}`}
                      </div>
                      <div className="text-[11px] sm:text-xs font-semibold text-slate-200 truncate">
                        {day.mode === 'water' ? 'Water' : 'Ball'}
                      </div>
                    </div>
                    <UpcomingIcon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        day.mode === 'water' ? 'text-sky-300/75' : 'text-purple-300/75'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </GlassPanel>

      {onOpenWeeklyChallenges && (
        <button
          type="button"
          onClick={onOpenWeeklyChallenges}
          data-testid="daily-open-weekly-btn"
          className="w-full min-h-[48px] glass-panel-subtle hover:bg-white/[0.09] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left border border-indigo-400/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
              <CalendarRange className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white">
                Weekly Challenges
              </div>
              <p className="text-xs text-slate-300/85 truncate">
                4 weekly objectives · up to 440 coins, 580 XP &amp; 2 boosters
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
        </button>
      )}
    </main>
  );
};
