import React from 'react';
import { Lock, Trophy } from 'lucide-react';
import { ACHIEVEMENT_DEFINITIONS } from '../achievements/achievementDefinitions';
import { GlassPanel } from '../components/shared/GlassPanel';
import { PlaceholderNotice } from '../components/shared/PlaceholderNotice';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import type { PlayerProfile } from '../types/profile';

interface AchievementsScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
}

export const AchievementsScreen: React.FC<AchievementsScreenProps> = ({
  profile,
  onBack,
}) => {
  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Achievements"
        subtitle="Local progress milestones across both game modes"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10">
        <PlaceholderNotice
          milestoneLabel="M1 Tracking Foundation"
          title="Achievement Catalog Ready"
          description="Achievement definitions and local progress persistence are wired into your profile save. Unlock triggers will fire automatically as you complete levels starting in Milestone 2."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ACHIEVEMENT_DEFINITIONS.map((def) => {
            const state = profile.achievements[def.id];
            const progress = state?.progress ?? 0;
            const percent = Math.min(100, Math.round((progress / def.target) * 100));
            const unlocked = state?.unlocked ?? false;

            return (
              <GlassPanel key={def.id} className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        unlocked
                          ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                          : 'bg-white/6 border-white/10 text-slate-400'
                      }`}
                    >
                      {unlocked ? <Trophy className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        {def.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300/80 mt-0.5">
                        {def.description}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-num text-xs text-amber-200 shrink-0">
                    +{def.rewardCoins}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300/80">
                    <span>{unlocked ? 'Unlocked' : 'In Progress'}</span>
                    <span className="font-mono-num">
                      {progress} / {def.target}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-400 transition-all duration-300"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              </GlassPanel>
            );
          })}
        </div>
      </main>
    </div>
  );
};
