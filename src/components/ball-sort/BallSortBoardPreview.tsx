import React, { useCallback, useId, useRef } from 'react';
import { resolveArrowNavigationIndex } from '../../game/shared/gameplayPolish';
import {
  getVisibleBallsDuringTransfers,
  type ActiveBallTransfer,
} from '../../game/shared/transferAnimation';
import type { PuzzleColorId } from '../../types/game';
import { PuzzleSvgGradientDefs } from '../shared/PuzzleSvgGradientDefs';
import { BallTransferOverlay } from './BallTransferOverlay';
import { BallTubeSvg } from './BallTubeSvg';

interface BallSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
  selectedIndex?: number | null;
  validTargetIndices?: number[];
  completedIndices?: boolean[];
  justCompletedIndex?: number | null;
  movedToIndex?: number | null;
  moveAnimationKey?: number;
  activeBallTransfer?: ActiveBallTransfer | null;
  activeBallTransfers?: readonly ActiveBallTransfer[];
  onBallTransferComplete?: (transferId: number) => void;
  invalidTubeIndex?: number | null;
  hintMove?: { fromIndex: number; toIndex: number } | null;
  reducedMotion?: boolean;
  disabled?: boolean;
  tubeStyleId?: string;
  ballSkinId?: string;
  onTubeTap?: (tubeIndex: number) => void;
}

export const BallSortBoardPreview: React.FC<BallSortBoardPreviewProps> = React.memo(({
  containers,
  capacity,
  showColorSymbols,
  selectedIndex = null,
  validTargetIndices,
  completedIndices,
  justCompletedIndex = null,
  movedToIndex = null,
  moveAnimationKey = 0,
  activeBallTransfer = null,
  activeBallTransfers,
  onBallTransferComplete,
  invalidTubeIndex = null,
  hintMove = null,
  reducedMotion = false,
  disabled = false,
  tubeStyleId,
  ballSkinId,
  onTubeTap,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const handleTransferDone = useCallback(
    (transferId: number) => {
      onBallTransferComplete?.(transferId);
    },
    [onBallTransferComplete],
  );
  const liveBallTransfers = reducedMotion
    ? []
    : activeBallTransfers ?? (activeBallTransfer ? [activeBallTransfer] : []);
  const hasLiveTransfer = liveBallTransfers.length > 0;
  const gradientPrefix = `bs-${useId().replace(/:/g, '')}`;
  const isInteractive = typeof onTubeTap === 'function';
  const compact = containers.length >= 9;

  const handleBoardKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isInteractive || disabled) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

    const targetEl = event.target as HTMLElement | null;
    const currentAttr = targetEl?.getAttribute?.('data-container-index');
    const currentIndex = currentAttr !== null && currentAttr !== undefined ? Number(currentAttr) : null;
    const nextIndex = resolveArrowNavigationIndex(
      event.key,
      Number.isInteger(currentIndex) ? currentIndex : null,
      containers.length,
    );
    if (nextIndex === null) return;

    const nextButton = boardRef.current?.querySelector<HTMLButtonElement>(
      `[data-container-index="${nextIndex}"]`,
    );
    if (nextButton) {
      event.preventDefault();
      nextButton.focus();
    }
  };

  return (
    <div
      ref={boardRef}
      onKeyDown={handleBoardKeyDown}
      className={`relative w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center px-1 sm:px-2 ${
        compact
          ? 'gap-x-2 gap-y-3.5 sm:gap-x-5 sm:gap-y-7 py-2 sm:py-5'
          : 'gap-x-2.5 gap-y-5 sm:gap-x-6 sm:gap-y-9 py-3.5 sm:py-6'
      }`}
      data-testid="ball-sort-board"
    >
      <PuzzleSvgGradientDefs
        prefix={gradientPrefix}
        mode="ball"
        tubeStyleId={tubeStyleId}
        ballSkinId={ballSkinId}
      />
      {containers.map((balls, idx) => {
        const hintRole =
          hintMove?.fromIndex === idx
            ? 'from'
            : hintMove?.toIndex === idx
              ? 'to'
              : null;
        const visibleBalls = getVisibleBallsDuringTransfers(balls, idx, liveBallTransfers);

        return (
          <BallTubeSvg
            key={idx}
            tubeIndex={idx}
            balls={visibleBalls}
            accessibleBalls={balls}
            capacity={capacity}
            compact={compact}
            showColorSymbols={showColorSymbols}
            interactive={isInteractive}
            disabled={disabled}
            isSelected={selectedIndex === idx}
            isValidTarget={Boolean(
              selectedIndex !== null &&
                !disabled &&
                validTargetIndices?.includes(idx),
            )}
            isCompleted={Boolean(completedIndices?.[idx])}
            justCompleted={justCompletedIndex === idx}
            isMoveTarget={!hasLiveTransfer && movedToIndex === idx}
            animationKey={!hasLiveTransfer && movedToIndex === idx ? moveAnimationKey : 0}
            isInvalidTarget={invalidTubeIndex === idx}
            isHinted={hintRole !== null}
            hintRole={hintRole}
            reducedMotion={reducedMotion}
            gradientPrefix={gradientPrefix}
            tubeStyleId={tubeStyleId}
            ballSkinId={ballSkinId}
            onSelect={onTubeTap}
          />
        );
      })}
      <BallTransferOverlay
        transfers={liveBallTransfers}
        boardRef={boardRef}
        showColorSymbols={showColorSymbols}
        ballSkinId={ballSkinId}
        onComplete={handleTransferDone}
      />
    </div>
  );
});
BallSortBoardPreview.displayName = 'BallSortBoardPreview';
