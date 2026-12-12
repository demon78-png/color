import React from 'react';
import { Grid3X3, Play } from 'lucide-react';
import { BallTubeSvg } from '../components/ball-sort/BallTubeSvg';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { WaterBottleSvg } from '../components/water-sort/WaterBottleSvg';
import { getModeSummaryStats } from '../progression/levelCatalog';
import type { GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface ModeSelectScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
  onStartMode: (mode: GameMode) => void;
  onOpenLevelSelect: (mode: GameMode) => void;
}

export const ModeSelectScreen: React.FC<ModeSelectScreenProps> = ({
  profile,
  onBack,
  onStartMode,
  onOpenLevelSelect,
}) => {
  const waterSummary = getModeSummaryStats(profile.progression.water);
  const ballSummary = getModeSummaryStats(profile.progression.ball);

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Select Game Mode"
        subtitle="Two distinct puzzle engines with separate progression"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* WATER SORT CARD */}
          <GlassPanel className="p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Water Sort
                  </h2>
                  <p className="text-sm text-sky-300 mt-0.5">
                    Level {profile.progression.water.currentLevel} of{' '}
                    {profile.progression.water.totalConfiguredLevels}
                  </p>
                </div>
                <span className="font-mono-num text-sm text-slate-300">
                  {waterSummary.totalStars} ★
                </span>
              </div>

              <div className="glass-panel-subtle rounded-2xl py-6 px-4 flex items-end justify-center gap-3 sm:gap-5">
                <WaterBottleSvg
                  bottleIndex={0}
                  layers={['crimson', 'azure', 'amber', 'emerald']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  compact
                />
                <WaterBottleSvg
                  bottleIndex={1}
                  layers={['emerald', 'amber', 'azure', 'crimson']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  compact
                />
                <WaterBottleSvg
                  bottleIndex={2}
                  layers={[]}
                  showColorSymbols={profile.settings.colorblindLabels}
                  compact
                />
              </div>

              <p className="text-base text-slate-200 leading-relaxed">
                Sort colored liquids into their matching bottles.
              </p>

              <div className="text-xs sm:text-sm text-slate-300/80 flex flex-wrap items-center gap-2">
                <span>{waterSummary.completedCount} Levels Completed</span>
                <span aria-hidden="true">·</span>
                <span>{profile.progression.water.highestUnlockedLevel} Unlocked</span>
                <span aria-hidden="true">·</span>
                <span>Engine Milestone: M2</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <GameButton
                variant="cyan"
                fullWidth
                onClick={() => onStartMode('water')}
              >
                <Play className="w-4 h-4 fill-current" />
                Enter Water Sort
              </GameButton>
              <GameButton
                variant="secondary"
                onClick={() => onOpenLevelSelect('water')}
              >
                <Grid3X3 className="w-4 h-4" />
                Levels
              </GameButton>
            </div>
          </GlassPanel>

          {/* BALL SORT CARD */}
          <GlassPanel className="p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Ball Sort
                  </h2>
                  <p className="text-sm text-purple-300 mt-0.5">
                    Level {profile.progression.ball.currentLevel} of{' '}
                    {profile.progression.ball.totalConfiguredLevels}
                  </p>
                </div>
                <span className="font-mono-num text-sm text-slate-300">
                  {ballSummary.totalStars} ★
                </span>
              </div>

              <div className="glass-panel-subtle rounded-2xl py-6 px-4 flex items-end justify-center gap-3 sm:gap-5">
                <BallTubeSvg
                  tubeIndex={0}
                  balls={['violet', 'teal', 'gold', 'coral']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  compact
                />
                <BallTubeSvg
                  tubeIndex={1}
                  balls={['coral', 'gold', 'teal', 'violet']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  compact
                />
                <BallTubeSvg
                  tubeIndex={2}
                  balls={[]}
                  showColorSymbols={profile.settings.colorblindLabels}
                  compact
                />
              </div>

              <p className="text-base text-slate-200 leading-relaxed">
                Sort matching colored balls into their correct tubes.
              </p>

              <div className="text-xs sm:text-sm text-slate-300/80 flex flex-wrap items-center gap-2">
                <span>{ballSummary.completedCount} Levels Completed</span>
                <span aria-hidden="true">·</span>
                <span>{profile.progression.ball.highestUnlockedLevel} Unlocked</span>
                <span aria-hidden="true">·</span>
                <span>Engine Milestone: M3</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <GameButton
                variant="violet"
                fullWidth
                onClick={() => onStartMode('ball')}
              >
                <Play className="w-4 h-4 fill-current" />
                Enter Ball Sort
              </GameButton>
              <GameButton
                variant="secondary"
                onClick={() => onOpenLevelSelect('ball')}
              >
                <Grid3X3 className="w-4 h-4" />
                Levels
              </GameButton>
            </div>
          </GlassPanel>
        </div>
      </main>
    </div>
  );
};
