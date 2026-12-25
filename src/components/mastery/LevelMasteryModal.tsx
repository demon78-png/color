import React from 'react';
import { Award, Check, Coins, Play, Sparkles } from 'lucide-react';
import {
  getEarnedMasteryTierCount,
  getLevelMasteryDefinition,
  getLevelMasteryRecord,
} from '../../profile/levelMastery';
import { getLevelProgress } from '../../progression/levelCatalog';
import type { GameMode } from '../../types/game';
import { LEVEL_MASTERY_TIERS } from '../../types/levelMastery';
import type { PlayerProfile } from '../../types/profile';
import { formatDifficultyLabel, formatDurationSeconds } from '../../utils/format';
import { GameButton } from '../shared/GameButton';
import { ModalDialog } from '../shared/ModalDialog';
import { MASTERY_TIER_META, MasteryTierIcon } from './LevelMasteryBadgeStrip';

interface LevelMasteryModalProps {
  open: boolean;
  profile: PlayerProfile;
  mode: GameMode;
  levelNumber: number;
  onPlayLevel: (mode: GameMode, levelNumber: number) => void;
  onClaimMastery?: (mode: GameMode, levelNumber: number) => { ok: boolean; coinsAwarded: number; xpAwarded: number };
  onClose: () => void;
}

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const LevelMasteryModal: React.FC<LevelMasteryModalProps> = ({
  open,
  profile,
  mode,
  levelNumber,
  onPlayLevel,
  onClaimMastery,
  onClose,
}) => {
  const def = getLevelMasteryDefinition(mode, levelNumber);
  const record = getLevelMasteryRecord(profile, mode, levelNumber);
  const progress = getLevelProgress(profile.progression[mode], levelNumber);
  const earnedCount = getEarnedMasteryTierCount(record);
  const unclaimedTiers = LEVEL_MASTERY_TIERS.filter(
    (t) => record[t] && !record.claimedTiers.includes(t),
  );
  const unclaimedCoins = unclaimedTiers.reduce(
    (sum, t) => sum + def.objectives[t].rewardCoins,
    0,
  );
  const unclaimedXp = unclaimedTiers.reduce(
    (sum, t) => sum + def.objectives[t].rewardXp,
    0,
  );
  const modeLabel = mode === 'water' ? 'Water Sort' : 'Ball Sort';

  return (
    <ModalDialog
      open={open}
      title={`${modeLabel} · Level ${levelNumber} Mastery`}
      subtitle={`${formatDifficultyLabel(def.difficulty)} · ${earnedCount} of 3 tiers earned`}
      onClose={onClose}
    >
      <div className="space-y-4" data-testid="level-mastery-modal">
        {/* Compact Existing Record Strip (read-only, untouched) */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="glass-panel-subtle rounded-xl py-2 px-2">
            <div className="text-[10.5px] text-slate-400">Stars</div>
            <div className="font-mono-num text-sm font-bold text-amber-200 mt-0.5">
              {progress.stars} / 3 ★
            </div>
          </div>
          <div className="glass-panel-subtle rounded-xl py-2 px-2">
            <div className="text-[10.5px] text-slate-400">Best Moves</div>
            <div className="font-mono-num text-sm font-bold text-emerald-300 mt-0.5">
              {progress.bestMoves ?? '—'}
            </div>
          </div>
          <div className="glass-panel-subtle rounded-xl py-2 px-2">
            <div className="text-[10.5px] text-slate-400">Best Time</div>
            <div className="font-mono-num text-sm font-bold text-sky-300 mt-0.5">
              {progress.bestTimeSeconds ? formatDurationSeconds(progress.bestTimeSeconds) : '—'}
            </div>
          </div>
        </div>

        {/* Bronze / Silver / Gold Objectives */}
        <div className="space-y-2.5">
          {LEVEL_MASTERY_TIERS.map((tier) => {
            const obj = def.objectives[tier];
            const earned = record[tier];
            const claimed = record.claimedTiers.includes(tier);
            const meta = MASTERY_TIER_META[tier];
            const iso =
              tier === 'bronze'
                ? record.bronzeAchievedAtIso
                : tier === 'silver'
                  ? record.silverAchievedAtIso
                  : record.goldAchievedAtIso;
            const achievedDate = formatShortDate(iso);

            return (
              <div
                key={obj.id}
                data-testid={`mastery-modal-tier-${tier}`}
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  earned ? meta.borderClass : 'bg-white/[0.03] border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                        earned
                          ? meta.badgeClass
                          : 'bg-white/[0.04] border-white/12 text-slate-400'
                      }`}
                    >
                      <MasteryTierIcon tier={tier} earned={earned} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`font-display text-sm font-bold ${earned ? meta.textClass : 'text-white'}`}>
                          {meta.label}: {obj.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/90 leading-snug mt-0.5">
                        {obj.description}
                      </p>
                    </div>
                  </div>
                  {earned ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/18 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200 shrink-0">
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>{claimed ? 'Claimed' : 'Earned'}</span>
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-slate-300/85 pt-1 border-t border-white/[0.07]">
                  <span className="inline-flex items-center gap-2.5">
                    <span className="inline-flex items-center gap-1 text-amber-200">
                      <Coins className="w-3 h-3 text-amber-300" aria-hidden="true" />
                      +{obj.rewardCoins} Coins
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-200">
                      <Sparkles className="w-3 h-3 text-sky-300" aria-hidden="true" />
                      +{obj.rewardXp} XP
                    </span>
                  </span>
                  <span className="text-slate-400">
                    {achievedDate ? `Earned ${achievedDate}` : `Par ${def.parMoves}`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed flex items-start gap-1.5">
          <Award className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Each mastery tier pays once per level. Earned tiers are permanent and never affect your existing stars or Perfect Badge.
          </span>
        </p>

        {unclaimedTiers.length > 0 && onClaimMastery && (
          <GameButton
            variant="primary"
            fullWidth
            data-testid="mastery-modal-claim-btn"
            onClick={() => onClaimMastery(mode, levelNumber)}
          >
            <Coins className="w-4 h-4 shrink-0" />
            <span>
              Claim Mastery Bonus (+{unclaimedCoins} Coins · +{unclaimedXp} XP)
            </span>
          </GameButton>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <GameButton variant="secondary" fullWidth onClick={onClose}>
            Close
          </GameButton>
          <GameButton
            variant={mode === 'water' ? 'cyan' : 'violet'}
            fullWidth
            disabled={!progress.unlocked}
            data-testid="mastery-modal-play-btn"
            onClick={() => {
              onClose();
              onPlayLevel(mode, levelNumber);
            }}
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{progress.completed ? 'Replay Level' : 'Play Level'}</span>
          </GameButton>
        </div>
      </div>
    </ModalDialog>
  );
};
