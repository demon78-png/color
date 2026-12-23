import React from 'react';
import { BookOpen, Play, Sparkles } from 'lucide-react';
import type { GameMode } from '../../types/game';
import { BallTubeSvg } from '../ball-sort/BallTubeSvg';
import { GameButton } from '../shared/GameButton';
import { GlassPanel } from '../shared/GlassPanel';
import { ModalDialog } from '../shared/ModalDialog';
import { PuzzleSvgGradientDefs } from '../shared/PuzzleSvgGradientDefs';
import { WaterBottleSvg } from '../water-sort/WaterBottleSvg';

interface WelcomeOnboardingModalProps {
  open: boolean;
  defaultMode: GameMode;
  colorblindLabels: boolean;
  reducedMotion?: boolean;
  isReplay?: boolean;
  onStartMode: (mode: GameMode, withTutorial: boolean) => void;
  onSkip: () => void;
}

export const WelcomeOnboardingModal: React.FC<WelcomeOnboardingModalProps> = ({
  open,
  defaultMode,
  colorblindLabels,
  reducedMotion = false,
  isReplay = false,
  onStartMode,
  onSkip,
}) => {
  return (
    <ModalDialog
      open={open}
      title="Welcome to Color Sorting Game"
      subtitle="1,000 handcrafted spatial puzzles across two relaxing modes"
      maxWidthClass="max-w-xl"
      reducedMotion={reducedMotion}
      onClose={onSkip}
    >
      <div className="space-y-3 sm:space-y-4" data-testid="welcome-onboarding-modal">
        <GlassPanel subtle className="p-3 sm:p-4 rounded-2xl flex items-start gap-2.5 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-indigo-500/20 border border-indigo-300/30 flex items-center justify-center shrink-0 text-indigo-200">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="space-y-0.5 sm:space-y-1 min-w-0">
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
              Tap a container to lift or select its top color, then tap a matching or empty
              container to sort every color cleanly into its own bottle or tube.
            </p>
            <p className="text-[11px] sm:text-xs text-slate-300/75">
              Offline-ready local saves · Replay tutorials anytime from Pause Menu or Settings.
            </p>
          </div>
        </GlassPanel>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {/* Water Sort Mode */}
          <div className="rounded-2xl bg-sky-500/[0.07] border border-sky-300/20 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5">
            <div className="space-y-1.5 sm:space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-white">
                  Water Sort
                </h3>
                <span className="text-[11px] font-semibold text-sky-300">500 Levels</span>
              </div>

              <div className="flex items-end justify-center gap-2 py-0.5 sm:py-1.5 scale-90 sm:scale-100 origin-center" aria-hidden="true">
                <PuzzleSvgGradientDefs prefix="welcome-w" mode="water" />
                <WaterBottleSvg
                  bottleIndex={0}
                  layers={['crimson', 'azure', 'amber']}
                  showColorSymbols={colorblindLabels}
                  gradientPrefix="welcome-w"
                  compact
                />
                <WaterBottleSvg
                  bottleIndex={1}
                  layers={['emerald', 'emerald', 'emerald', 'emerald']}
                  showColorSymbols={colorblindLabels}
                  gradientPrefix="welcome-w"
                  compact
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Pour matching top liquid layers into glass bottles until each bottle holds a single color.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <GameButton
                variant="cyan"
                className="px-3 py-2 text-xs font-semibold min-h-[40px]"
                data-testid="welcome-play-water"
                onClick={() => onStartMode('water', false)}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </GameButton>
              <GameButton
                variant="secondary"
                className="px-3 py-2 text-xs font-semibold min-h-[40px]"
                data-testid="welcome-tutorial-water"
                onClick={() => onStartMode('water', true)}
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-300" />
                <span>Tutorial</span>
              </GameButton>
            </div>
          </div>

          {/* Ball Sort Mode */}
          <div className="rounded-2xl bg-purple-500/[0.07] border border-purple-300/20 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3.5">
            <div className="space-y-1.5 sm:space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base sm:text-lg font-bold text-white">
                  Ball Sort
                </h3>
                <span className="text-[11px] font-semibold text-purple-300">500 Levels</span>
              </div>

              <div className="flex items-end justify-center gap-2 py-0.5 sm:py-1.5 scale-90 sm:scale-100 origin-center" aria-hidden="true">
                <PuzzleSvgGradientDefs prefix="welcome-b" mode="ball" />
                <BallTubeSvg
                  tubeIndex={0}
                  balls={['violet', 'gold', 'teal']}
                  showColorSymbols={colorblindLabels}
                  gradientPrefix="welcome-b"
                  compact
                />
                <BallTubeSvg
                  tubeIndex={1}
                  balls={['coral', 'coral', 'coral', 'coral']}
                  showColorSymbols={colorblindLabels}
                  gradientPrefix="welcome-b"
                  compact
                />
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                Lift and drop glossy spheres one ball at a time into matching or empty vertical tubes.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <GameButton
                variant="violet"
                className="px-3 py-2 text-xs font-semibold min-h-[40px]"
                data-testid="welcome-play-ball"
                onClick={() => onStartMode('ball', false)}
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Play</span>
              </GameButton>
              <GameButton
                variant="secondary"
                className="px-3 py-2 text-xs font-semibold min-h-[40px]"
                data-testid="welcome-tutorial-ball"
                onClick={() => onStartMode('ball', true)}
              >
                <BookOpen className="w-3.5 h-3.5 text-purple-300" />
                <span>Tutorial</span>
              </GameButton>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-2.5 pt-1 border-t border-white/10">
          <GameButton
            variant="ghost"
            className="text-xs sm:text-sm"
            data-testid="welcome-skip-btn"
            onClick={onSkip}
          >
            {isReplay ? 'Close Guide' : 'Skip Onboarding'}
          </GameButton>

          <GameButton
            variant="primary"
            className="text-sm font-semibold"
            data-testid="welcome-start-default-btn"
            onClick={() => onStartMode(defaultMode, false)}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              Start Playing {defaultMode === 'water' ? 'Water Sort' : 'Ball Sort'}
            </span>
          </GameButton>
        </div>
      </div>
    </ModalDialog>
  );
};
