import React from 'react';
import { BookOpen, Grid3X3, Play } from 'lucide-react';
import { BallTubeSvg } from '../components/ball-sort/BallTubeSvg';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { PuzzleSvgGradientDefs } from '../components/shared/PuzzleSvgGradientDefs';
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
  onOpenTutorial?: (mode: GameMode) => void;
}

export const ModeSelectScreen: React.FC<ModeSelectScreenProps> = ({
  profile,
  onBack,
  onStartMode,
  onOpenLevelSelect,
  onOpenTutorial,
}) => {
  const waterSummary = getModeSummaryStats(profile.progression.water);
  const ballSummary = getModeSummaryStats(profile.progression.ball);

  return (
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Select Game Mode"
        subtitle="Two distinct puzzle modes with independent progression"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-8 animate-screen-enter">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* WATER SORT CARD */}
          <GlassPanel className="p-6 sm:p-8 flex flex-col justify-between gap-6 transition-colors hover:border-sky-300/25">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Water Sort
                  </h2>
                  <p className="text-sm text-sky-300 mt-0.5 font-mono-num">
                    Level {profile.progression.water.currentLevel} of{' '}
                    {profile.progression.water.totalConfiguredLevels}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-semibold text-amber-200">
                  {waterSummary.totalStars} ★
                </span>
              </div>

              <div className="glass-panel-subtle rounded-2xl py-6 px-4 flex items-end justify-center gap-3 sm:gap-5">
                <PuzzleSvgGradientDefs prefix="modesel-w" mode="water" />
                <WaterBottleSvg
                  bottleIndex={0}
                  layers={['crimson', 'azure', 'amber', 'emerald']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="modesel-w"
                  compact
                />
                <WaterBottleSvg
                  bottleIndex={1}
                  layers={['emerald', 'amber', 'azure', 'crimson']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="modesel-w"
                  compact
                />
                <WaterBottleSvg
                  bottleIndex={2}
                  layers={[]}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="modesel-w"
                  compact
                />
              </div>

              <p className="text-base text-slate-200 leading-relaxed">
                Pour matching top liquids across glass bottles until every bottle holds a single color.
              </p>

              <div className="text-xs sm:text-sm text-slate-300/80 flex flex-wrap items-center gap-2 font-mono-num">
                <span>{waterSummary.completedCount} Completed</span>
                <span aria-hidden="true">·</span>
                <span>{profile.progression.water.highestUnlockedLevel} Unlocked</span>
                <span aria-hidden="true">·</span>
                <span>{waterSummary.maxStars} Max Stars</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <GameButton
                variant="cyan"
                className="flex-1 min-w-[160px]"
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
              {onOpenTutorial && (
                <GameButton
                  variant="ghost"
                  aria-label="Open Water Sort tutorial"
                  data-testid="mode-select-water-tutorial"
                  onClick={() => onOpenTutorial('water')}
                >
                  <BookOpen className="w-4 h-4 text-sky-300" />
                  <span>Tutorial</span>
                </GameButton>
              )}
            </div>
          </GlassPanel>

          {/* BALL SORT CARD */}
          <GlassPanel className="p-6 sm:p-8 flex flex-col justify-between gap-6 transition-colors hover:border-purple-300/25">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Ball Sort
                  </h2>
                  <p className="text-sm text-purple-300 mt-0.5 font-mono-num">
                    Level {profile.progression.ball.currentLevel} of{' '}
                    {profile.progression.ball.totalConfiguredLevels}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-semibold text-amber-200">
                  {ballSummary.totalStars} ★
                </span>
              </div>

              <div className="glass-panel-subtle rounded-2xl py-6 px-4 flex items-end justify-center gap-3 sm:gap-5">
                <PuzzleSvgGradientDefs prefix="modesel-b" mode="ball" />
                <BallTubeSvg
                  tubeIndex={0}
                  balls={['violet', 'teal', 'gold', 'coral']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="modesel-b"
                  compact
                />
                <BallTubeSvg
                  tubeIndex={1}
                  balls={['coral', 'gold', 'teal', 'violet']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="modesel-b"
                  compact
                />
                <BallTubeSvg
                  tubeIndex={2}
                  balls={[]}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="modesel-b"
                  compact
                />
              </div>

              <p className="text-base text-slate-200 leading-relaxed">
                Lift and drop glossy spheres one by one into matching or empty vertical tubes.
              </p>

              <div className="text-xs sm:text-sm text-slate-300/80 flex flex-wrap items-center gap-2 font-mono-num">
                <span>{ballSummary.completedCount} Completed</span>
                <span aria-hidden="true">·</span>
                <span>{profile.progression.ball.highestUnlockedLevel} Unlocked</span>
                <span aria-hidden="true">·</span>
                <span>{ballSummary.maxStars} Max Stars</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <GameButton
                variant="violet"
                className="flex-1 min-w-[160px]"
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
              {onOpenTutorial && (
                <GameButton
                  variant="ghost"
                  aria-label="Open Ball Sort tutorial"
                  data-testid="mode-select-ball-tutorial"
                  onClick={() => onOpenTutorial('ball')}
                >
                  <BookOpen className="w-4 h-4 text-purple-300" />
                  <span>Tutorial</span>
                </GameButton>
              )}
            </div>
          </GlassPanel>
        </div>
      </main>
    </div>
  );
};
