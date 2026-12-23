export interface TutorialAnnouncementInput {
  modeTitle: string;
  stepIndex: number;
  totalSteps: number;
  stepTitle: string;
  stepDescription: string;
  isReplay?: boolean;
}

/**
 * Formats a concise, self-contained screen-reader announcement for a tutorial
 * step transition so assistive tech reads the updated context immediately.
 */
export function buildTutorialStepAnnouncement(
  input: TutorialAnnouncementInput,
): string {
  const safeTotal = Math.max(1, Math.round(input.totalSteps));
  const safeStep = Math.min(safeTotal, Math.max(1, Math.round(input.stepIndex) + 1));
  const replayTag = input.isReplay ? ' (Replay)' : '';
  return `${input.modeTitle}${replayTag}, Step ${safeStep} of ${safeTotal}: ${input.stepTitle}. ${input.stepDescription}`;
}

export type TutorialKeyboardStepAction = 'prev' | 'next' | 'none';

/**
 * Resolves ArrowLeft / ArrowRight step navigation inside the tutorial overlay
 * without stealing modified shortcuts or dismissing the final step prematurely.
 */
export function resolveTutorialKeyboardStepAction(input: {
  key: string;
  stepIndex: number;
  totalSteps: number;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}): TutorialKeyboardStepAction {
  if (input.altKey || input.ctrlKey || input.metaKey || input.shiftKey) {
    return 'none';
  }
  const safeTotal = Math.max(1, Math.round(input.totalSteps));
  if (input.key === 'ArrowRight') {
    return input.stepIndex < safeTotal - 1 ? 'next' : 'none';
  }
  if (input.key === 'ArrowLeft') {
    return input.stepIndex > 0 ? 'prev' : 'none';
  }
  return 'none';
}
