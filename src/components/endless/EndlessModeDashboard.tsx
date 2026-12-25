import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Flame,
  Infinity as InfinityIcon,
  Play,
  RotateCcw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { soundService } from '../../audio/soundService';
import {
  ENDLESS_BAND_LABELS,
  getEndlessDifficultyConfig,
} from '../../endless/endlessDifficulty';
import type { EndlessModeState, EndlessSingleModeState } from '../../types/endless';
import type { GameMode } from '../../types/game';
import { GameButton } from '../shared/GameButton';
import { GlassPanel } from '../shared/GlassPanel';
import { StatusBadge } from '../shared/StatusBadge';

interface EndlessModeDashboardProps {
  endlessState: EndlessModeState;
  saveConflictDetected: boolean;
  onStartOrContinue: (mode: GameMode) => void;
  onRequestRestartRun: (mode: GameMode) => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

function formatShortDate(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Recently';
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Recently';
  }
}

interface ModeCardProps {
  mode: GameMode;
  state: EndlessSingleModeState;
  saveConflictDetected: boolean;
  onStartOrContinue: (mode: GameMode) => void;
  onRequestRestartRun: (mode: GameMode) => void;
}

const EndlessModeCard: React.FC<ModeCardProps> = ({
  mode,
  state,
  saveConflictDetected,
  onStartOrContinue,
  onRequestRestartRun,
}) => {
  const isWater = mode === 'water';
  const activeRun = state.activeRun;
  const nextStageIndex = activeRun ? activeRun.stageIndex : 1;
  const currentDifficulty = getEndlessDifficultyConfig(mode, nextStageIndex);
  const currentStreak = activeRun?.currentStreak ?? 0;

  const accentBorder = isWater
    ? 'border-sky-400/20'
    : 'border-purple-400/20';
  const accentText = isWater ? 'text-sky-200' : 'text-purple-200';
  const iconBg = isWater
    ? 'bg-sky-500/15 border-sky-400/25 text-sky-300'
    : 'bg-purple-500/15 border-purple-400/25 text-purple-300';

  return (
    <GlassPanel
      className={`p-5 sm:p-6 flex flex-col justify-between gap-5 ${accentBorder}`}
      data-testid={`endless-card-${mode}`}
    >
      <div className="space-y-4">
        {/* Card header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${iconBg}`}
            >
              <InfinityIcon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {isWater ? 'Water Sort Endless' : 'Ball Sort Endless'}
                </h2>
                <StatusBadge tone={activeRun ? 'ready' : 'neutral'}>
                  {activeRun ? `Stage ${activeRun.stageIndex}` : 'Ready'}
                </StatusBadge>
              </div>
              <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
                {isWater
                  ? 'Infinite solver-verified liquid puzzles with gradual complexity scaling.'
                  : 'Infinite solver-verified sphere puzzles with gradual complexity scaling.'}
              </p>
            </div>
          </div>
        </div>

        {/* Independent stats grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1">
            <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Streak</span>
            </div>
            <div
              className="font-display text-xl font-bold text-white font-mono-num"
              data-testid={`endless-${mode}-current-streak`}
            >
              {currentStreak}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1">
            <div className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Best</span>
            </div>
            <div
              className="font-display text-xl font-bold text-amber-200 font-mono-num"
              data-testid={`endless-${mode}-best-streak`}
            >
              {state.bestStreak}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Solved
            </div>
            <div
              className="font-display text-xl font-bold text-white font-mono-num"
              data-testid={`endless-${mode}-total-completed`}
            >
              {state.totalCompleted}
            </div>
          </div>

          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-1">
            <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Tier
            </div>
            <div
              className={`font-display text-base sm:text-lg font-bold truncate ${accentText}`}
              data-testid={`endless-${mode}-difficulty`}
            >
              {currentDifficulty.label}
            </div>
          </div>
        </div>

        {/* Next stage parameters */}
        <div className="rounded-xl bg-white/[0.03] border border-white/8 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 font-mono-num">
          <span>
            Next: Stage {currentDifficulty.stageIndex} · {currentDifficulty.config.colorCount} colors ·{' '}
            {currentDifficulty.config.emptyContainerCount} empty
          </span>
          {activeRun && (
            <span
              className="text-slate-400 truncate max-w-[220px]"
              title={activeRun.currentSeed}
            >
              {activeRun.currentSeed}
            </span>
          )}
        </div>

        {/* Recent completions summary */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Recent Completions
          </h3>
          {state.recentCompletions.length === 0 ? (
            <p
              className="text-xs text-slate-400/90 rounded-xl bg-white/[0.025] border border-dashed border-white/10 px-3.5 py-3"
              data-testid={`endless-${mode}-empty-recent`}
            >
              No Endless stages completed yet. Start a run to record your first streak.
            </p>
          ) : (
            <ul className="space-y-1.5" aria-label={`Recent ${isWater ? 'Water' : 'Ball'} Endless completions`}>
              {state.recentCompletions.slice(0, 3).map((entry) => (
                <li
                  key={`${entry.runId}-${entry.stageIndex}-${entry.completedAtIso}`}
                  className="rounded-xl bg-white/[0.03] border border-white/8 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-100 font-medium font-mono-num">
                    Stage {entry.stageIndex} · {ENDLESS_BAND_LABELS[entry.difficultyBand]} ({entry.colorCount} colors)
                  </span>
                  <span className="text-slate-300 font-mono-num">
                    {entry.movesUsed} moves · par {entry.parMoves} · {formatShortDate(entry.completedAtIso)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
        <GameButton
          variant={isWater ? 'cyan' : 'violet'}
          disabled={saveConflictDetected}
          data-testid={`endless-start-${mode}`}
          onClick={() => {
            soundService.play('tap');
            onStartOrContinue(mode);
          }}
          className="w-full sm:flex-1 min-w-0"
        >
          <Play className="w-4 h-4 fill-current shrink-0" />
          <span>{activeRun ? 'Continue Run' : 'Start Run'}</span>
        </GameButton>

        {activeRun && (
          <GameButton
            variant="secondary"
            disabled={saveConflictDetected}
            data-testid={`endless-restart-${mode}`}
            onClick={() => {
              soundService.play('tap');
              onRequestRestartRun(mode);
            }}
            className="w-full sm:w-auto shrink-0"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Restart</span>
          </GameButton>
        )}
      </div>
    </GlassPanel>
  );
};

export const EndlessModeDashboard: React.FC<EndlessModeDashboardProps> = ({
  endlessState,
  saveConflictDetected,
  onStartOrContinue,
  onRequestRestartRun,
  onBack,
  onOpenSettings,
}) => {
  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6" data-testid="endless-dashboard">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <GameButton
            variant="ghost"
            size="sm"
            onClick={() => {
              soundService.play('tap');
              onBack();
            }}
            data-testid="endless-back-btn"
            aria-label="Back to Main Menu"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Menu</span>
          </GameButton>
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Endless Mode
            </h1>
            <p className="text-xs sm:text-sm text-slate-300/85">
              Separate infinite runs for Water Sort and Ball Sort.
            </p>
          </div>
        </div>
      </header>

      {/* Multi-tab conflict guard */}
      {saveConflictDetected && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-400/35 bg-amber-950/50 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-100"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <p className="leading-snug">
              Another open tab updated your save. Resolve the conflict in Settings before starting or restarting an Endless run.
            </p>
          </div>
          <GameButton variant="secondary" size="sm" onClick={onOpenSettings}>
            Open Settings
          </GameButton>
        </div>
      )}

      {/* Mode cards */}
      <section aria-label="Endless Mode Selection" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <EndlessModeCard
          mode="water"
          state={endlessState.water}
          saveConflictDetected={saveConflictDetected}
          onStartOrContinue={onStartOrContinue}
          onRequestRestartRun={onRequestRestartRun}
        />
        <EndlessModeCard
          mode="ball"
          state={endlessState.ball}
          saveConflictDetected={saveConflictDetected}
          onStartOrContinue={onStartOrContinue}
          onRequestRestartRun={onRequestRestartRun}
        />
      </section>

      {/* Clear isolation & rules ledger */}
      <GlassPanel className="p-4 sm:p-5 border-white/10">
        <div className="flex items-start gap-3 text-xs sm:text-sm text-slate-300/90 leading-relaxed">
          <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold text-white">Endless Mode Rules</p>
            <p>
              Every puzzle is generated deterministically from its run seed and solver-verified before play, scaling gradually from 4 up to 12 colors with 2 empty containers. Boosters use your existing inventory. Restarting a run resets its active streak to 0 while keeping your Best Streak and Total Solved records. Standard 1–500 level progression, stars, coins, XP, Daily Challenges, and Weekly Challenges remain completely separate.
            </p>
          </div>
        </div>
      </GlassPanel>
    </div>
  );
};
