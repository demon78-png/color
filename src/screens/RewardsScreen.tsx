import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Coins,
  Flame,
  Gift,
  Lightbulb,
  Lock,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  Star,
  Undo2,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { rewardedAdService } from '../ads/rewardedAdService';
import { BoosterPurchaseModal } from '../components/game/BoosterPurchaseModal';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { canPurchaseBooster, type BoosterPurchaseResult } from '../economy/boosterService';
import { BOOSTER_DEFINITIONS, BOOSTER_LIST } from '../economy/economyConfig';
import {
  getDailyRewardStatus,
  type DailyRewardClaimResult,
} from '../rewards/dailyRewardsService';
import {
  getStarChestsOverview,
  type StarChestClaimResult,
} from '../rewards/starChestService';
import type { BoosterId, BoosterInventory } from '../types/economy';
import type { PlayerProfile } from '../types/profile';

interface RewardsScreenProps {
  profile: PlayerProfile;
  onClaimDailyReward: () => DailyRewardClaimResult;
  onClaimStarChest: (chestId: string) => StarChestClaimResult;
  onBuyBooster: (boosterId: BoosterId) => BoosterPurchaseResult;
  onBack: () => void;
}

function formatBoosterGifts(boosters: Partial<BoosterInventory>): string {
  const parts: string[] = [];
  (Object.keys(boosters) as BoosterId[]).forEach((id) => {
    const qty = boosters[id];
    if (qty && qty > 0) {
      parts.push(`+${qty} ${BOOSTER_DEFINITIONS[id].shortName}`);
    }
  });
  return parts.join(' · ');
}

function getBoosterIcon(id: BoosterId) {
  switch (id) {
    case 'undo':
      return <Undo2 className="w-5 h-5 text-sky-300" />;
    case 'hint':
      return <Lightbulb className="w-5 h-5 text-amber-300" />;
    case 'extra_bottle':
      return <PlusCircle className="w-5 h-5 text-cyan-300" />;
    case 'extra_tube':
      return <PlusCircle className="w-5 h-5 text-purple-300" />;
  }
}

export const RewardsScreen: React.FC<RewardsScreenProps> = ({
  profile,
  onClaimDailyReward,
  onClaimStarChest,
  onBuyBooster,
  onBack,
}) => {
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [confirmBoosterId, setConfirmBoosterId] = useState<BoosterId | null>(null);

  const adStatus = rewardedAdService.getAvailability('daily_bonus_coins');
  const dailyStatus = useMemo(() => getDailyRewardStatus(profile), [profile]);
  const starChests = useMemo(() => getStarChestsOverview(profile), [profile]);
  const recentTransactions = profile.economy.transactions.slice(0, 6);

  const handleDailyClaim = () => {
    const res = onClaimDailyReward();
    if (res.ok) {
      soundService.play('reward');
      soundService.pulseHaptic('success');
      const gifts = formatBoosterGifts(res.boostersAwarded);
      setFeedbackMessage(
        `Day ${res.claimedDayNumber} claimed: +${res.coinsAwarded} Coins${gifts ? ` & ${gifts}` : ''}!`,
      );
    } else {
      soundService.play('invalid');
      setFeedbackMessage(res.error ?? 'Daily reward could not be claimed.');
    }
  };

  const handleChestClaim = (chestId: string, title: string) => {
    const res = onClaimStarChest(chestId);
    if (res.ok) {
      soundService.play('reward');
      soundService.pulseHaptic('success');
      const gifts = formatBoosterGifts(res.boostersAwarded);
      setFeedbackMessage(
        `${title} opened: +${res.coinsAwarded} Coins${gifts ? ` & ${gifts}` : ''}!`,
      );
    } else {
      soundService.play('invalid');
      setFeedbackMessage(res.error ?? 'Star chest is not ready yet.');
    }
  };

  const handleConfirmShopPurchase = (boosterId: BoosterId) => {
    const res = onBuyBooster(boosterId);
    setConfirmBoosterId(null);
    if (res.ok) {
      soundService.play('reward');
      soundService.pulseHaptic('light');
      setFeedbackMessage(
        `Purchased 1 ${BOOSTER_DEFINITIONS[boosterId].name} for ${res.price} Coins (now ${res.newCount} owned).`,
      );
    } else {
      soundService.play('invalid');
      setFeedbackMessage(res.error ?? 'Could not complete booster purchase.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Rewards & Boosters"
        subtitle="Daily gifts, star chests & coin booster shop"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-6 pb-12 animate-screen-enter">
        {feedbackMessage && (
          <div role="status" aria-live="polite">
            <GlassPanel
              subtle
              className="px-4 py-3 rounded-2xl border-emerald-400/30 bg-emerald-500/10 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span data-testid="rewards-feedback">{feedbackMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackMessage(null)}
                className="min-h-[36px] px-3 rounded-xl text-xs font-medium text-slate-200 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </GlassPanel>
          </div>
        )}

        {/* Section 1: Daily Login Rewards (7-Day Cycle) */}
        <GlassPanel className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-amber-300" />
                <h2 className="font-display text-xl font-bold text-white">
                  Daily Login Rewards
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-300/85">
                Claim once per calendar day across a 7-day cycle. Missing a day resets your consecutive streak.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div
                className="glass-panel-subtle rounded-2xl px-3.5 py-2 flex items-center gap-2"
                data-testid="daily-streak-display"
              >
                <Flame className="w-4 h-4 text-amber-300" />
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-wider text-slate-300/70">
                    Streak
                  </div>
                  <div className="font-mono-num text-sm font-bold text-white">
                    {dailyStatus.effectiveStreakCount} Day
                    {dailyStatus.effectiveStreakCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              <GameButton
                variant={dailyStatus.canClaim ? 'primary' : 'secondary'}
                disabled={!dailyStatus.canClaim}
                onClick={handleDailyClaim}
                data-testid="claim-daily-reward-btn"
              >
                <Gift className="w-4 h-4" />
                <span>
                  {dailyStatus.canClaim
                    ? `Claim Day ${dailyStatus.currentDayNumber}`
                    : 'Claimed Today'}
                </span>
              </GameButton>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {dailyStatus.days.map(({ definition, state }) => {
              const isClaimable = state === 'claimable';
              const isClaimed = state === 'claimed_cycle';
              const boosterSummary = formatBoosterGifts(definition.boosters);

              return (
                <div
                  key={definition.dayNumber}
                  data-testid={`daily-day-${definition.dayNumber}`}
                  data-state={state}
                  className={`rounded-2xl p-3 border flex flex-col justify-between gap-2 transition-colors ${
                    isClaimable
                      ? 'bg-indigo-500/20 border-indigo-400/60 shadow-[0_0_20px_rgba(99,102,241,0.22)]'
                      : isClaimed
                        ? 'bg-emerald-500/12 border-emerald-400/35'
                        : 'bg-white/[0.04] border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-xs font-bold text-white">
                      Day {definition.dayNumber}
                    </span>
                    {isClaimed && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    )}
                    {isClaimable && (
                      <span className="text-[10px] font-semibold text-indigo-200">
                        Ready
                      </span>
                    )}
                    {state === 'next_up' && (
                      <span className="text-[10px] font-medium text-amber-200">
                        Next
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <div className="font-mono-num text-sm font-bold text-amber-200 flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5 text-amber-300" />
                      <span>+{definition.coins}</span>
                    </div>
                    {boosterSummary && (
                      <div className="text-[11px] text-slate-200/85 leading-tight">
                        {boosterSummary}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </GlassPanel>

        {/* Section 2: Star Milestone Chests */}
        <GlassPanel className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Star className="w-5 h-5 text-amber-300 fill-amber-300" />
                <h2 className="font-display text-xl font-bold text-white">
                  Star Milestone Chests
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-300/85">
                Earn stars in Water Sort and Ball Sort to unlock treasure chests packed with coins and boosters.
              </p>
            </div>

            <div className="glass-panel-subtle rounded-2xl px-4 py-2 flex items-center gap-2.5 shrink-0">
              <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
              <span className="font-mono-num text-sm font-bold text-white" data-testid="total-stars-earned">
                {starChests.totalStarsEarned} Total Stars
              </span>
            </div>
          </div>

          {starChests.nextChest && (
            <div className="glass-panel-subtle rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-200 font-medium">
                  Next Target: {starChests.nextChest.definition.title}
                </span>
                <span className="font-mono-num text-amber-200 font-semibold">
                  {starChests.totalStarsEarned} / {starChests.nextChest.definition.requiredStars} Stars
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-sky-400 transition-[width] duration-300"
                  style={{ width: `${starChests.nextChest.progressPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {starChests.items.map((item) => {
              const { definition, status, remainingStars, progressPercent } = item;
              const gifts = formatBoosterGifts(definition.boosters);

              return (
                <GlassPanel
                  key={definition.id}
                  subtle
                  className={`p-4 flex flex-col justify-between gap-3.5 border ${
                    status === 'claimable'
                      ? 'border-amber-300/50 bg-amber-400/10'
                      : status === 'claimed'
                        ? 'border-emerald-400/30 bg-emerald-500/8'
                        : 'border-white/10'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-semibold text-amber-200 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                        {definition.requiredStars} Stars
                      </span>
                      {status === 'claimed' ? (
                        <span className="text-xs font-medium text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Claimed
                        </span>
                      ) : status === 'locked' ? (
                        <span className="text-xs text-slate-400 flex items-center gap-1">
                          <Lock className="w-3.5 h-3.5" />
                          {remainingStars} ★ left
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-amber-200">
                          Unlocked
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-base font-bold text-white">
                      {definition.title}
                    </h3>
                    <p className="text-xs text-slate-300/80 leading-relaxed">
                      +{definition.coins} Coins{gifts ? ` · ${gifts}` : ''}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-300 transition-[width] duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>

                    <GameButton
                      variant={status === 'claimable' ? 'primary' : 'secondary'}
                      fullWidth
                      disabled={status !== 'claimable'}
                      onClick={() => handleChestClaim(definition.id, definition.title)}
                      data-testid={`claim-chest-${definition.id}`}
                    >
                      <Gift className="w-4 h-4" />
                      <span>
                        {status === 'claimed'
                          ? 'Opened'
                          : status === 'claimable'
                            ? 'Open Chest'
                            : 'Locked'}
                      </span>
                    </GameButton>
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        </GlassPanel>

        {/* Section 3: Booster Inventory & Shop */}
        <GlassPanel className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-sky-300" />
                <h2 className="font-display text-xl font-bold text-white">
                  Booster Inventory &amp; Coin Shop
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-300/85">
                Stock up with in-game coins earned from puzzles, daily logins, and chests. Level Restart is always free.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {BOOSTER_LIST.map((booster) => {
              const owned = profile.boosters[booster.id];
              const purchaseCheck = canPurchaseBooster(profile, booster.id);

              return (
                <GlassPanel
                  key={booster.id}
                  subtle
                  className="p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-white/8 border border-white/10 flex items-center justify-center">
                        {getBoosterIcon(booster.id)}
                      </div>
                      <span
                        className="font-mono-num text-xs font-bold text-slate-100 bg-white/8 px-2.5 py-1 rounded-lg border border-white/10"
                        data-testid={`shop-owned-${booster.id}`}
                      >
                        Owned: {owned}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {booster.name}
                      </h3>
                      <p className="text-xs text-slate-300/80 leading-relaxed mt-1">
                        {booster.description}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300/75">Price</span>
                      <span className="font-mono-num font-bold text-amber-200 flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5 text-amber-300" />
                        {booster.priceCoins} Coins
                      </span>
                    </div>

                    <GameButton
                      variant={purchaseCheck.canPurchase ? 'cyan' : 'secondary'}
                      fullWidth
                      onClick={() => setConfirmBoosterId(booster.id)}
                      data-testid={`shop-buy-${booster.id}`}
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>
                        {purchaseCheck.canPurchase
                          ? `Buy (${booster.priceCoins} Coins)`
                          : `Need ${purchaseCheck.shortfall} More`}
                      </span>
                    </GameButton>
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        </GlassPanel>

        {/* Section 4: Recent Economy Ledger & Ad-Free Boundary */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <GlassPanel subtle className="p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-white">
              Recent Coin Activity
            </h3>
            {recentTransactions.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-300/75">
                Complete levels, claim rewards, or buy boosters to record traceable coin transactions.
              </p>
            ) : (
              <div className="space-y-2" data-testid="recent-transactions-list">
                {recentTransactions.map((txn) => (
                  <div
                    key={txn.id}
                    className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-white/8 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-100 font-medium truncate">
                        {txn.source.replace(/_/g, ' ')}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-400 truncate">
                        {txn.id}
                      </div>
                    </div>
                    <span
                      className={`font-mono-num font-bold shrink-0 ${
                        txn.type === 'earning' ? 'text-emerald-300' : 'text-amber-200'
                      }`}
                    >
                      {txn.type === 'earning' ? '+' : '-'}
                      {txn.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </GlassPanel>

          <GlassPanel subtle className="p-5 flex items-start gap-3.5">
            <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="font-display text-base font-semibold text-white">
                Fair Local Economy · Zero Forced Ads
              </h3>
              <p className="text-xs sm:text-sm text-slate-300/80 leading-relaxed">
                Provider: {rewardedAdService.providerName} · {adStatus.reason}
              </p>
            </div>
          </GlassPanel>
        </div>
      </main>

      <BoosterPurchaseModal
        open={confirmBoosterId !== null}
        boosterId={confirmBoosterId}
        coinBalance={profile.coinBalance}
        modeVariant="cyan"
        actionVerb="buy_only"
        onConfirm={handleConfirmShopPurchase}
        onClose={() => setConfirmBoosterId(null)}
      />
    </div>
  );
};
