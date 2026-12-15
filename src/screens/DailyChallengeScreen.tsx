import React from 'react';
import { Calendar, Flame } from 'lucide-react';
import { GlassPanel } from '../components/shared/GlassPanel';
import { PlaceholderNotice } from '../components/shared/PlaceholderNotice';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import type { PlayerProfile } from '../types/profile';

interface DailyChallengeScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
}

const SAMPLE_WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const DailyChallengeScreen: React.FC<DailyChallengeScreenProps> = ({
  profile,
  onBack,
}) => {
  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Daily Challenge"
        subtitle="Rotating daily seeded puzzles"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10 animate-screen-enter">
        <PlaceholderNotice
          milestoneLabel="Upcoming Mode"
          title="Daily Challenge Calendar"
          description="Special daily challenge boards alternating between Water Sort and Ball Sort are planned for a future update. Daily Login Rewards are available right now in Rewards & Shop."
          plannedScope={[
            'Guaranteed-solvable daily challenge board',
            'Dedicated challenge streak & bonus chest',
            'Alternating Water Sort & Ball Sort days',
            'Zero-network offline calendar seeding',
          ]}
        />

        <GlassPanel className="p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-5 h-5 text-amber-300" />
              <h3 className="font-display text-lg font-bold text-white">
                Weekly Streak Preview
              </h3>
            </div>
            <div className="flex items-center gap-1.5 text-sm text-amber-200">
              <Flame className="w-4 h-4 text-amber-400" />
              <span className="font-mono-num">{profile.statistics.currentStreakDays}d</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {SAMPLE_WEEK_DAYS.map((day, index) => (
              <div
                key={day}
                className="glass-panel-subtle rounded-2xl py-3 px-1 flex flex-col items-center justify-center gap-1.5 opacity-80"
              >
                <span className="text-xs text-slate-300/80">{day}</span>
                <span className="font-mono-num text-sm font-semibold text-white">
                  {index + 1}
                </span>
              </div>
            ))}
          </div>
        </GlassPanel>
      </main>
    </div>
  );
};
