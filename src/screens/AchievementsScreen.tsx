import React from 'react';
import { AchievementShowcase } from '../components/profile/AchievementShowcase';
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
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Achievements"
        subtitle="Milestones earned across Water Sort & Ball Sort"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 pb-10 animate-screen-enter">
        <AchievementShowcase profile={profile} />
      </main>
    </div>
  );
};
