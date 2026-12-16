import React from 'react';
import { Lock, Trophy } from 'lucide-react';
import { ACHIEVEMENT_DEFINITIONS } from '../achievements/achievementDefinitions';
import { GlassPanel } from '../components/shared/GlassPanel';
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
  const unlockedCount = ACHIEVEMENT_DEFINITIONS.filter(
    (def) => profile.achievements[def.id]?.unlocked,
  ).length;
  const totalCount = ACHIEVEMENT_DEFINITIONS.length;
  const overallPercent = Math.round((unlockedCount / Math.max(1, totalCount)) * 100);

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Achievements"
        subtitle="Milestones earned across Water Sort & Ball Sort"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10 animate-screen-enter">
        <GlassPanel className="p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-300/35 flex items-center justify-center text-amber-300 shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                  Mastery Progress
                </h2>
                <p className="text-xs sm:text-sm text-slate-300/80">
                  Unlock milestones automatically as you complete levels in either mode.
                </p>
              </div>
            </div>

            <span className="font-mono-num text-sm sm:text-base font-bold text-amber-200 shrink-0">
              {unlockedCount} / {totalCount}
            </span>
          </div>

          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-indigo-400 transition-[width] duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>
        </GlassPanel>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {ACHIEVEMENT_DEFINITIONS.map((def) => {
            const state = profile.achievements[def.id];
            const progress = state?.progress ?? 0;
            const percent = Math.min(100, Math.round((progress / def.target) * 100));
            const unlocked = state?.unlocked ?? false;

            return (
              <GlassPanel
                key={def.id}
                className={`p-5 space-y-3 ${
                  unlocked ? 'border-amber-300/30' : ''
                }`}
              >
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
                  <span className="font-mono-num text-xs font-semibold text-amber-200 shrink-0">
                    +{def.rewardCoins}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-300/80">
                    <span className={unlocked ? 'text-emerald-300 font-medium' : ''}>
                      {unlocked ? 'Unlocked' : 'In Progress'}
                    </span>
                    <span className="font-mono-num">
                      {progress} / {def.target}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ${
                        unlocked ? 'bg-amber-300' : 'bg-indigo-400'
                      }`}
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
