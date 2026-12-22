import React, { useMemo, useState } from 'react';
import {
  Clock,
  Droplets,
  CircleDot,
  Footprints,
  History,
  Info,
  ShieldCheck,
  Star,
  Trophy,
} from 'lucide-react';
import { soundService } from '../../audio/soundService';
import { GlassPanel } from '../shared/GlassPanel';
import { StatusBadge, type StatusBadgeTone } from '../shared/StatusBadge';
import {
  buildPersonalRecordsDashboard,
  compareBestPerformance,
  compareFastestCompletion,
  compareFewestMoves,
  formatParDeltaLabel,
  formatRecordMetricLabel,
  type LevelPersonalRecordItem,
  type ModePersonalRecordsSummary,
} from '../../profile/personalRecords';
import type { GameMode } from '../../types/game';
import type { PersonalRecordMetric, PlayerProfile } from '../../types/profile';
import { formatDurationSeconds, formatNumber } from '../../utils/format';

type ModeFilter = 'all' | GameMode;
type LevelSortKey = 'level' | 'fastest' | 'moves' | 'performance';

interface PersonalRecordsPanelProps {
  profile: PlayerProfile;
}

const INITIAL_LEVELS_SHOWN = 25;

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function getMetricTone(metric: PersonalRecordMetric): StatusBadgeTone {
  switch (metric) {
    case 'both':
      return 'warning';
    case 'fastest_time':
      return 'success';
    case 'fewest_moves':
      return 'accent';
  }
}

function getModeLabel(mode: GameMode): string {
  return mode === 'water' ? 'Water Sort' : 'Ball Sort';
}

interface HighlightCardProps {
  testId: string;
  title: string;
  icon: React.ReactNode;
  record: LevelPersonalRecordItem | null;
  primaryValue: string;
  emptyText: string;
  detailLine: string | null;
  accentClass: string;
}

const HighlightCard: React.FC<HighlightCardProps> = ({
  testId,
  title,
  icon,
  record,
  primaryValue,
  emptyText,
  detailLine,
  accentClass,
}) => {
  return (
    <div
      data-testid={testId}
      className="rounded-2xl bg-slate-950/50 border border-white/10 p-4 flex flex-col gap-2 min-w-0"
    >
      <div className="flex items-center gap-2 text-xs font-medium text-slate-300/85">
        <span className={`shrink-0 ${accentClass}`} aria-hidden="true">
          {icon}
        </span>
        <span className="truncate">{title}</span>
      </div>

      {record ? (
        <>
          <div className="font-mono-num text-xl sm:text-2xl font-bold text-white leading-tight break-words">
            {primaryValue}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300/85">
            <span className="font-semibold text-white">Level {record.levelNumber}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-amber-200">{record.stars}★</span>
          </div>
          {detailLine && (
            <div className="font-mono-num text-[11px] text-slate-400 leading-snug">
              {detailLine}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-1">
          <div className="font-mono-num text-xl font-bold text-slate-500">—</div>
          <p className="text-[11px] text-slate-400 leading-snug">{emptyText}</p>
        </div>
      )}
    </div>
  );
};

interface ModeRecordsSectionProps {
  summary: ModePersonalRecordsSummary;
  sortKey: LevelSortKey;
  onSortChange: (key: LevelSortKey) => void;
}

const ModeRecordsSection: React.FC<ModeRecordsSectionProps> = ({
  summary,
  sortKey,
  onSortChange,
}) => {
  const [showAllLevels, setShowAllLevels] = useState(false);

  const sortedLevels = useMemo(() => {
    const items = [...summary.levelRecords];
    switch (sortKey) {
      case 'fastest':
        items.sort(compareFastestCompletion);
        break;
      case 'moves':
        items.sort(compareFewestMoves);
        break;
      case 'performance':
        items.sort(compareBestPerformance);
        break;
      case 'level':
      default:
        items.sort((a, b) => a.levelNumber - b.levelNumber);
        break;
    }
    return items;
  }, [summary.levelRecords, sortKey]);

  const visibleLevels = showAllLevels
    ? sortedLevels
    : sortedLevels.slice(0, INITIAL_LEVELS_SHOWN);

  const isWater = summary.mode === 'water';
  const modeTitle = getModeLabel(summary.mode);
  const accentText = isWater ? 'text-sky-300' : 'text-purple-300';
  const headerIcon = isWater ? (
    <Droplets className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
  ) : (
    <CircleDot className="w-5 h-5 text-purple-300 shrink-0" aria-hidden="true" />
  );

  const fastest = summary.fastestCompletion;
  const fewest = summary.fewestMoves;
  const best = summary.bestPerformance;

  return (
    <GlassPanel
      data-testid={`records-mode-${summary.mode}`}
      className="p-4 sm:p-5 space-y-4"
    >
      {/* Mode Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {headerIcon}
          <div className="min-w-0">
            <h3 className="font-display text-lg font-bold text-white truncate">
              {modeTitle} Records
            </h3>
            <p className="font-mono-num text-[11px] text-slate-300/75">
              {summary.completedLevelsCount} levels recorded · {summary.timedLevelsCount} timed ·{' '}
              {summary.perfectLevelsCount} perfect ·{' '}
              {formatNumber(summary.totalRecordedCompletions)} total clears
            </p>
          </div>
        </div>
        <StatusBadge tone={isWater ? 'success' : 'accent'} className="self-start sm:self-auto">
          {modeTitle}
        </StatusBadge>
      </div>

      {/* 3 Highlight Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <HighlightCard
          testId={`records-${summary.mode}-fastest`}
          title="Fastest Completion"
          icon={<Clock className="w-4 h-4" />}
          accentClass={accentText}
          record={fastest}
          primaryValue={fastest ? formatDurationSeconds(fastest.bestTimeSeconds) : '—'}
          emptyText={
            summary.completedLevelsCount > 0
              ? 'Legacy clears have no timer yet. Replay or clear a level to record time.'
              : `Complete a ${modeTitle} level to record your fastest time.`
          }
          detailLine={
            fastest
              ? `${fastest.bestMoves} moves · ${formatParDeltaLabel(fastest.parDelta)}`
              : null
          }
        />

        <HighlightCard
          testId={`records-${summary.mode}-fewest-moves`}
          title="Fewest Moves"
          icon={<Footprints className="w-4 h-4" />}
          accentClass={accentText}
          record={fewest}
          primaryValue={fewest ? `${fewest.bestMoves} moves` : '—'}
          emptyText={`Complete a ${modeTitle} level to record your fewest moves.`}
          detailLine={
            fewest
              ? `${formatParDeltaLabel(fewest.parDelta)} · Time ${formatDurationSeconds(fewest.bestTimeSeconds)}`
              : null
          }
        />

        <HighlightCard
          testId={`records-${summary.mode}-best-performance`}
          title="Best Performance"
          icon={<Trophy className="w-4 h-4" />}
          accentClass="text-amber-300"
          record={best}
          primaryValue={best ? `${best.stars}★` : '—'}
          emptyText={`Complete a ${modeTitle} level to highlight your top performance.`}
          detailLine={
            best
              ? best.parDelta !== null
                ? `${formatParDeltaLabel(best.parDelta)} · ${best.bestMoves} moves · ${formatDurationSeconds(best.bestTimeSeconds)}`
                : `${best.bestMoves} moves · Time ${formatDurationSeconds(best.bestTimeSeconds)}`
              : null
          }
        />
      </div>

      {/* Per-Level Records List */}
      {summary.levelRecords.length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300/80">
              Per-Level Personal Bests
            </h4>
            <div
              role="group"
              aria-label={`Sort ${modeTitle} level records`}
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: 'level', label: 'Level' },
                  { id: 'fastest', label: 'Fastest' },
                  { id: 'moves', label: 'Moves' },
                  { id: 'performance', label: 'Best' },
                ] as const
              ).map((opt) => {
                const active = sortKey === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      soundService.play('tap');
                      onSortChange(opt.id);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      active
                        ? 'bg-indigo-500/30 border border-indigo-300/45 text-white'
                        : 'bg-white/6 border border-white/10 text-slate-300 hover:bg-white/12 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <ul
            data-testid={`records-${summary.mode}-level-list`}
            className="divide-y divide-white/8 rounded-2xl border border-white/10 bg-slate-950/35 overflow-hidden"
          >
            {visibleLevels.map((item) => (
              <li
                key={`${item.mode}-${item.levelNumber}`}
                className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                  <span className="font-display font-bold text-sm text-white shrink-0">
                    Level {item.levelNumber}
                  </span>
                  <span className="font-mono-num text-amber-200 inline-flex items-center gap-0.5 shrink-0">
                    {item.stars}
                    <Star className="w-3 h-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                  </span>
                  {item.perfect && (
                    <span
                      title="Perfect Level Badge"
                      data-testid={`records-${summary.mode}-level-${item.levelNumber}-perfect`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-400/12 border border-amber-300/30 text-[10.5px] font-semibold text-amber-200 shrink-0"
                    >
                      <ShieldCheck className="w-3 h-3 text-amber-300" aria-hidden="true" />
                      <span>Perfect</span>
                    </span>
                  )}
                  <span className="text-slate-400 font-mono-num">
                    {item.completionCount === 1
                      ? '1 clear'
                      : `${item.completionCount} clears`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-num text-slate-200">
                  <span>
                    <span className="text-slate-400">Moves: </span>
                    <span className="font-semibold text-white">{item.bestMoves}</span>
                    {item.parDelta !== null && (
                      <span className="text-slate-400 ml-1">
                        ({item.parDelta === 0 ? 'par' : item.parDelta < 0 ? item.parDelta : `+${item.parDelta}`})
                      </span>
                    )}
                  </span>
                  <span>
                    <span className="text-slate-400">Time: </span>
                    <span className="font-semibold text-white">
                      {formatDurationSeconds(item.bestTimeSeconds)}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>

          {sortedLevels.length > INITIAL_LEVELS_SHOWN && (
            <button
              type="button"
              onClick={() => {
                soundService.play('tap');
                setShowAllLevels((prev) => !prev);
              }}
              className="w-full min-h-[40px] rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              {showAllLevels
                ? `Show fewer (${INITIAL_LEVELS_SHOWN})`
                : `Show all ${sortedLevels.length} recorded levels`}
            </button>
          )}
        </div>
      )}
    </GlassPanel>
  );
};

export const PersonalRecordsPanel: React.FC<PersonalRecordsPanelProps> = ({
  profile,
}) => {
  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [sortKey, setSortKey] = useState<LevelSortKey>('level');

  const dashboard = useMemo(
    () => buildPersonalRecordsDashboard(profile),
    [profile],
  );

  const filteredRecent = useMemo(() => {
    if (modeFilter === 'all') return dashboard.recentRecords;
    return dashboard.recentRecords.filter((entry) => entry.mode === modeFilter);
  }, [dashboard.recentRecords, modeFilter]);

  const showWater = modeFilter === 'all' || modeFilter === 'water';
  const showBall = modeFilter === 'all' || modeFilter === 'ball';

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Summary + Mode Filter */}
      <GlassPanel subtle className="p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Personal Best Records</span>
            </h2>
            <p className="font-mono-num text-xs text-slate-300/80">
              {dashboard.totalLevelsWithRecords} levels with records ·{' '}
              {dashboard.totalTimedLevels} with active clear times
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter personal records by game mode"
            className="grid grid-cols-3 sm:flex gap-1.5"
          >
            {(
              [
                { id: 'all', label: 'All Modes' },
                { id: 'water', label: 'Water Sort' },
                { id: 'ball', label: 'Ball Sort' },
              ] as const
            ).map((opt) => {
              const active = modeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`records-filter-${opt.id}`}
                  onClick={() => {
                    soundService.play('tap');
                    setModeFilter(opt.id);
                  }}
                  className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer touch-manipulation whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    active
                      ? 'bg-indigo-500/35 border border-indigo-300/45 text-white'
                      : 'bg-white/6 border border-white/10 text-slate-300 hover:bg-white/12 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] sm:text-xs text-slate-300/75 flex items-start gap-2 pt-0.5 leading-relaxed">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Best Performance is ranked strictly from genuine play data: Stars earned, then moves vs. par, raw moves, and active play time (excluding paused or background time). Ties never overwrite earlier records.
          </span>
        </p>
      </GlassPanel>

      {/* Mode Sections (Strictly Separate) */}
      {showWater && (
        <ModeRecordsSection
          summary={dashboard.water}
          sortKey={sortKey}
          onSortChange={setSortKey}
        />
      )}

      {showBall && (
        <ModeRecordsSection
          summary={dashboard.ball}
          sortKey={sortKey}
          onSortChange={setSortKey}
        />
      )}

      {/* Recent Personal Records */}
      <GlassPanel
        data-testid="records-recent-section"
        className="p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <History className="w-4 h-4 text-indigo-300 shrink-0" aria-hidden="true" />
            <span>Recent Personal Records</span>
          </h3>
          <span className="font-mono-num text-[11px] text-slate-400">
            {filteredRecent.length} shown
          </span>
        </div>

        {filteredRecent.length === 0 ? (
          <div
            data-testid="records-recent-empty"
            className="rounded-2xl border border-white/10 bg-slate-950/35 px-4 py-6 text-center space-y-1"
          >
            <p className="text-sm font-semibold text-slate-200">
              No personal records recorded yet
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Clear any level or beat your previous fewest moves or fastest active time to see it logged here.
            </p>
          </div>
        ) : (
          <ul
            data-testid="records-recent-list"
            className="divide-y divide-white/8 rounded-2xl border border-white/10 bg-slate-950/35 overflow-hidden"
          >
            {filteredRecent.map((entry) => (
              <li
                key={entry.id}
                className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span className="font-semibold text-white">
                    {getModeLabel(entry.mode)} · Lvl {entry.levelNumber}
                  </span>
                  <StatusBadge tone={getMetricTone(entry.metric)}>
                    {entry.isFirstRecord
                      ? 'First Clear'
                      : formatRecordMetricLabel(entry.metric)}
                  </StatusBadge>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-slate-300">
                  <span className="text-amber-200">{entry.stars}★</span>
                  <span>{entry.moves} moves</span>
                  <span>{formatDurationSeconds(entry.timeSeconds)}</span>
                  <span className="text-slate-400">
                    {formatShortDate(entry.achievedAtIso)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  );
};
