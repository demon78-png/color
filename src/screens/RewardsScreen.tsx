import React from 'react';
import { Gift, ShieldCheck } from 'lucide-react';
import { rewardedAdService } from '../ads/rewardedAdService';
import { GlassPanel } from '../components/shared/GlassPanel';
import { PlaceholderNotice } from '../components/shared/PlaceholderNotice';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { PLANNED_REWARD_ITEMS } from '../rewards/rewardDefinitions';
import type { PlayerProfile } from '../types/profile';

interface RewardsScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
}

export const RewardsScreen: React.FC<RewardsScreenProps> = ({ profile, onBack }) => {
  const adStatus = rewardedAdService.getAvailability('daily_bonus_coins');

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Rewards"
        subtitle="Coin chests, streak bonuses & optional rewards"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10">
        <PlaceholderNotice
          milestoneLabel="Future Milestone Placeholder"
          title="Rewards & Bonus Chests"
          description="Claimable daily login gifts, star chests, and optional rewarded-video bonuses will be enabled in a later milestone. Core gameplay remains 100% playable without advertisements."
          plannedScope={[
            'Daily login coin rewards',
            'Star milestone treasure chests',
            'Optional rewarded-ad bonus coins',
            'Zero mandatory ads or paywalls',
          ]}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {PLANNED_REWARD_ITEMS.map((reward) => (
            <GlassPanel key={reward.id} className="p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-pink-500/20 border border-pink-400/30 flex items-center justify-center text-pink-300">
                  <Gift className="w-5 h-5" />
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  {reward.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-300/80 leading-relaxed">
                  {reward.description}
                </p>
              </div>
              <div className="text-sm font-mono-num font-semibold text-amber-200 pt-2 border-t border-white/10">
                +{reward.coinAmount} Coins (Planned)
              </div>
            </GlassPanel>
          ))}
        </div>

        <GlassPanel subtle className="p-5 flex items-start gap-3.5">
          <ShieldCheck className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="font-display text-base font-semibold text-white">
              Monetization Architecture Status
            </h3>
            <p className="text-xs sm:text-sm text-slate-300/80">
              Provider: {rewardedAdService.providerName} · {adStatus.reason}
            </p>
          </div>
        </GlassPanel>
      </main>
    </div>
  );
};
