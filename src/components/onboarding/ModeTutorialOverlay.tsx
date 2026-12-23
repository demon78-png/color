import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Pause,
  PlusCircle,
  RotateCcw,
  Undo2,
  X,
} from 'lucide-react';
import { soundService } from '../../audio/soundService';
import {
  BOOSTER_QUICK_GUIDES,
  MODE_TUTORIALS,
  type TutorialStepDefinition,
} from '../../onboarding/onboardingConfig';
import {
  buildTutorialStepAnnouncement,
  resolveTutorialKeyboardStepAction,
} from '../../onboarding/tutorialAccessibility';
import type { GameMode } from '../../types/game';
import { BallTubeSvg } from '../ball-sort/BallTubeSvg';
import { GameButton } from '../shared/GameButton';
import { PuzzleSvgGradientDefs } from '../shared/PuzzleSvgGradientDefs';
import {
  canRestoreFocusTo,
  getFocusableModalElements,
  isTopmostModal,
  registerOpenModal,
  resolveTabTrapTarget,
  unregisterOpenModal,
} from '../shared/modalFocus';
import { WaterBottleSvg } from '../water-sort/WaterBottleSvg';

interface ModeTutorialOverlayProps {
  open: boolean;
  mode: GameMode;
  colorblindLabels: boolean;
  reducedMotion?: boolean;
  isReplay?: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

const TutorialVisualPreview: React.FC<{
  mode: GameMode;
  step: TutorialStepDefinition;
  colorblindLabels: boolean;
}> = ({ mode, step, colorblindLabels }) => {
  if (step.highlightArea === 'board') {
    if (mode === 'water') {
      return (
        <div
          className="rounded-2xl bg-slate-950/60 border border-sky-300/20 px-4 py-3 flex items-end justify-center gap-3 sm:gap-5"
          aria-hidden="true"
        >
          <PuzzleSvgGradientDefs prefix="tut-w" mode="water" />
          <div className="flex flex-col items-center gap-1">
            <WaterBottleSvg
              bottleIndex={0}
              layers={['crimson', 'azure', 'azure']}
              isSelected={step.id !== 'water_goal'}
              showColorSymbols={colorblindLabels}
              gradientPrefix="tut-w"
              compact
            />
            <span className="text-[10px] font-medium text-sky-300">Source</span>
          </div>
          <ArrowRight className="w-5 h-5 text-sky-300 self-center shrink-0 mb-5" />
          <div className="flex flex-col items-center gap-1">
            <WaterBottleSvg
              bottleIndex={1}
              layers={step.id === 'water_goal' ? ['azure', 'azure', 'azure', 'azure'] : ['crimson', 'azure']}
              isCompleted={step.id === 'water_goal'}
              showColorSymbols={colorblindLabels}
              gradientPrefix="tut-w"
              compact
            />
            <span className="text-[10px] font-medium text-slate-300">
              {step.id === 'water_goal' ? 'Completed' : 'Matching Top'}
            </span>
          </div>
        </div>
      );
    }

    return (
      <div
        className="rounded-2xl bg-slate-950/60 border border-purple-300/20 px-4 py-3 flex items-end justify-center gap-3 sm:gap-5"
        aria-hidden="true"
      >
        <PuzzleSvgGradientDefs prefix="tut-b" mode="ball" />
        <div className="flex flex-col items-center gap-1">
          <BallTubeSvg
            tubeIndex={0}
            balls={['violet', 'gold', 'coral']}
            isSelected={step.id !== 'ball_goal'}
            showColorSymbols={colorblindLabels}
            gradientPrefix="tut-b"
            compact
          />
          <span className="text-[10px] font-medium text-purple-300">Lift Top Ball</span>
        </div>
        <ArrowRight className="w-5 h-5 text-purple-300 self-center shrink-0 mb-5" />
        <div className="flex flex-col items-center gap-1">
          <BallTubeSvg
            tubeIndex={1}
            balls={step.id === 'ball_goal' ? ['coral', 'coral', 'coral', 'coral'] : ['violet', 'coral']}
            isCompleted={step.id === 'ball_goal'}
            showColorSymbols={colorblindLabels}
            gradientPrefix="tut-b"
            compact
          />
          <span className="text-[10px] font-medium text-slate-300">
            {step.id === 'ball_goal' ? 'Completed' : 'Matching Top'}
          </span>
        </div>
      </div>
    );
  }

  if (step.highlightArea === 'dock') {
    const modeBoosters = BOOSTER_QUICK_GUIDES.filter(
      (b) =>
        b.id === 'undo' ||
        b.id === 'hint' ||
        (mode === 'water' ? b.id === 'extra_bottle' : b.id === 'extra_tube'),
    );

    return (
      <div className="rounded-2xl bg-slate-950/60 border border-white/12 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
        {modeBoosters.map((booster) => (
          <div
            key={booster.id}
            className="rounded-xl bg-white/[0.05] border border-white/10 p-2.5 flex items-start gap-2.5 sm:flex-col sm:gap-1.5"
          >
            <div
              className={`w-8 h-8 rounded-lg bg-white/8 flex items-center justify-center shrink-0 ${
                mode === 'water' ? 'text-sky-300' : 'text-purple-300'
              }`}
            >
              {booster.id === 'undo' && <Undo2 className="w-4 h-4" />}
              {booster.id === 'hint' && <Lightbulb className="w-4 h-4" />}
              {(booster.id === 'extra_bottle' || booster.id === 'extra_tube') && (
                <PlusCircle className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white">{booster.shortName}</div>
              <p className="text-[11px] text-slate-300/80 leading-snug mt-0.5">
                {booster.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-slate-950/60 border border-white/12 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div className="rounded-xl bg-white/[0.05] border border-white/10 p-2.5 flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-white/8 flex items-center justify-center shrink-0 text-indigo-300">
          <Pause className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white">Pause Menu (Top Left)</div>
          <p className="text-[11px] text-slate-300/80 leading-snug mt-0.5">
            Switch levels, change settings, or replay this tutorial anytime.
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-white/[0.05] border border-white/10 p-2.5 flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-white/8 flex items-center justify-center shrink-0 text-emerald-300">
          <RotateCcw className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white">Restart Level (Free)</div>
          <p className="text-[11px] text-slate-300/80 leading-snug mt-0.5">
            Reset all containers back to the opening layout with zero coin cost.
          </p>
        </div>
      </div>
    </div>
  );
};

export const ModeTutorialOverlay: React.FC<ModeTutorialOverlayProps> = ({
  open,
  mode,
  colorblindLabels,
  reducedMotion = false,
  isReplay = false,
  onComplete,
  onSkip,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const titleId = useId();
  const modalInstanceId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  const definition = MODE_TUTORIALS[mode];
  const totalSteps = definition.steps.length;
  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;
  const totalStepsRef = useRef(totalSteps);
  totalStepsRef.current = totalSteps;
  const currentStep = definition.steps[Math.min(stepIndex, totalSteps - 1)];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex >= totalSteps - 1;
  const stepAnnouncement = buildTutorialStepAnnouncement({
    modeTitle: definition.title,
    stepIndex,
    totalSteps,
    stepTitle: currentStep.title,
    stepDescription: currentStep.description,
    isReplay,
  });

  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open, mode]);

  // Keep focus safely inside active controls when Back becomes disabled or Next turns into Finish
  useEffect(() => {
    if (!open) return;
    const dialogEl = panelRef.current;
    if (!dialogEl) return;
    const active = document.activeElement as HTMLElement | null;
    const lostFocus =
      !active || active === document.body || !dialogEl.contains(active);
    const activeDisabled =
      active instanceof HTMLButtonElement && active.disabled;
    if (lostFocus || activeDisabled) {
      const target = isLastStep
        ? dialogEl.querySelector<HTMLButtonElement>('[data-testid="tutorial-finish-btn"]') ??
          dialogEl.querySelector<HTMLButtonElement>('[data-testid="tutorial-next-btn"]')
        : dialogEl.querySelector<HTMLButtonElement>('[data-testid="tutorial-next-btn"]') ??
          dialogEl.querySelector<HTMLButtonElement>('[data-testid="tutorial-finish-btn"]');
      (target ?? dialogEl).focus({ preventScroll: true });
    }
  }, [open, stepIndex, isLastStep]);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    registerOpenModal(modalInstanceId, () => onSkipRef.current());

    const focusIntoDialog = () => {
      const dialogEl = panelRef.current;
      if (!dialogEl) return;
      const focusables = getFocusableModalElements(dialogEl);
      const initialTarget = focusables[0] ?? dialogEl;
      initialTarget.focus({ preventScroll: true });
    };

    focusIntoDialog();

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopmostModal(modalInstanceId)) return;

      if (event.key === 'Escape') {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        onSkipRef.current();
        return;
      }

      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const target = event.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        const liveTotal = totalStepsRef.current;
        const action = resolveTutorialKeyboardStepAction({
          key: event.key,
          stepIndex: stepIndexRef.current,
          totalSteps: liveTotal,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
        });
        if (action === 'next') {
          event.preventDefault();
          soundService.play('tap');
          setStepIndex((prev) => Math.min(liveTotal - 1, prev + 1));
        } else if (action === 'prev') {
          event.preventDefault();
          soundService.play('tap');
          setStepIndex((prev) => Math.max(0, prev - 1));
        }
        return;
      }

      if (event.key === 'Tab') {
        const dialogEl = panelRef.current;
        if (!dialogEl) return;
        const focusables = getFocusableModalElements(dialogEl);
        const activeEl = document.activeElement as HTMLElement | null;
        const activeInside = activeEl ? dialogEl.contains(activeEl) : false;
        const nextTarget = resolveTabTrapTarget(
          focusables,
          activeInside ? activeEl : null,
          dialogEl,
          event.shiftKey,
        );
        if (nextTarget) {
          event.preventDefault();
          nextTarget.focus({ preventScroll: true });
        }
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (!isTopmostModal(modalInstanceId)) return;
      const dialogEl = panelRef.current;
      if (!dialogEl) return;
      const target = event.target as Node | null;
      if (target && dialogEl.contains(target)) {
        return;
      }
      const focusables = getFocusableModalElements(dialogEl);
      const fallbackTarget = focusables[0] ?? dialogEl;
      fallbackTarget.focus({ preventScroll: true });
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      unregisterOpenModal(modalInstanceId);

      const previousEl = previousFocusRef.current;
      previousFocusRef.current = null;
      if (canRestoreFocusTo(previousEl)) {
        previousEl.focus({ preventScroll: true });
      }
    };
  }, [open, modalInstanceId]);

  if (!open) return null;

  const badgeTone =
    mode === 'water'
      ? 'bg-sky-500/20 border-sky-300/35 text-sky-200'
      : 'bg-purple-500/20 border-purple-300/35 text-purple-200';
  const dotActiveTone = mode === 'water' ? 'bg-sky-300' : 'bg-purple-300';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#040714]/76 backdrop-blur-sm overflow-y-auto overscroll-y-contain"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onSkip();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={`tutorial-overlay-${mode}`}
        className={`w-full max-w-lg glass-panel rounded-3xl p-4 sm:p-6 shadow-2xl my-auto focus:outline-none ${
          reducedMotion ? '' : 'animate-modal-enter'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold ${badgeTone}`}
              >
                {definition.title}
              </span>
              <span
                className="text-xs font-mono-num text-slate-300/80"
                data-testid="tutorial-step-counter"
              >
                Step {stepIndex + 1} of {totalSteps}
              </span>
              {isReplay && (
                <span className="text-[11px] text-slate-400">· Replay</span>
              )}
            </div>
            <h2
              id={titleId}
              className="font-display text-xl sm:text-2xl font-bold text-white leading-tight"
              data-testid="tutorial-step-title"
            >
              {currentStep.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundService.play('tap');
              onSkip();
            }}
            aria-label="Skip and close tutorial"
            data-testid="tutorial-close-x"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <span
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="tutorial-step-announcement"
        >
          {stepAnnouncement}
        </span>

        <div className="space-y-3.5">
          <div
            key={currentStep.id}
            data-testid="tutorial-step-body"
            data-reduced-motion={reducedMotion ? 'true' : 'false'}
            className={`space-y-3.5 ${reducedMotion ? '' : 'animate-tutorial-step'}`}
          >
            <TutorialVisualPreview
              mode={mode}
              step={currentStep}
              colorblindLabels={colorblindLabels}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                  {currentStep.accentBadge}
                </span>
                {currentStep.highlightControls && currentStep.highlightControls.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {currentStep.highlightControls.map((ctrl) => (
                      <span
                        key={ctrl}
                        className="px-2 py-0.5 rounded-md bg-white/8 border border-white/12 text-[11px] font-medium text-slate-200"
                      >
                        {ctrl}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-sm text-slate-200 leading-relaxed">
                {currentStep.description}
              </p>

              {currentStep.tip && (
                <p className="text-xs text-slate-300/80 rounded-xl bg-white/[0.04] border border-white/8 px-3 py-2 leading-relaxed">
                  Tip: {currentStep.tip}
                </p>
              )}
            </div>
          </div>

          {/* Step indicators */}
          <div className="flex items-center justify-center gap-1.5 pt-1" aria-hidden="true">
            {definition.steps.map((step, idx) => (
              <span
                key={step.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex ? `w-6 ${dotActiveTone}` : 'w-1.5 bg-white/20'
                }`}
              />
            ))}
          </div>

          {/* Navigation Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <GameButton
              variant="ghost"
              className="px-3 py-2 text-xs sm:text-sm min-h-[42px]"
              data-testid="tutorial-skip-btn"
              onClick={onSkip}
            >
              Skip Tutorial
            </GameButton>

            <div className="flex items-center gap-2">
              <GameButton
                variant="secondary"
                disabled={isFirstStep}
                className="px-3.5 py-2 text-xs sm:text-sm min-h-[42px]"
                data-testid="tutorial-back-btn"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </GameButton>

              {isLastStep ? (
                <GameButton
                  variant={mode === 'water' ? 'cyan' : 'violet'}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold min-h-[42px]"
                  data-testid="tutorial-finish-btn"
                  onClick={onComplete}
                >
                  <span>Start Sorting</span>
                </GameButton>
              ) : (
                <GameButton
                  variant={mode === 'water' ? 'cyan' : 'violet'}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold min-h-[42px]"
                  data-testid="tutorial-next-btn"
                  onClick={() =>
                    setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1))
                  }
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </GameButton>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
