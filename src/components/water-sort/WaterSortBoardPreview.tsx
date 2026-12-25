import React, { useCallback, useId, useRef } from 'react';
import { resolveArrowNavigationIndex } from '../../game/shared/gameplayPolish';
import {
  getWaterBottleDisplayState,
  type ActiveWaterPourTransfer,
} from '../../game/shared/transferAnimation';
import type { PuzzleColorId } from '../../types/game';
import { PuzzleSvgGradientDefs } from '../shared/PuzzleSvgGradientDefs';
import { WaterBottleSvg } from './WaterBottleSvg';
import { WaterPourOverlay } from './WaterPourOverlay';

export interface ActivePourAnimation {
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
  amount?: number;
  animationKey?: number;
}

interface WaterSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
  selectedIndex?: number | null;
  validTargetIndices?: number[];
  completedIndices?: boolean[];
  justCompletedIndex?: number | null;
  pouringMove?: ActivePourAnimation | null;
  activePour?: ActiveWaterPourTransfer | null;
  activePours?: readonly ActiveWaterPourTransfer[];
  onPourComplete?: (transferId: number) => void;
  invalidBottleIndex?: number | null;
  hintMove?: { fromIndex: number; toIndex: number } | null;
  reducedMotion?: boolean;
  disabled?: boolean;
  bottleStyleId?: string;
  onBottleTap?: (bottleIndex: number) => void;
}

export const WaterSortBoardPreview: React.FC<WaterSortBoardPreviewProps> = React.memo(({
  containers,
  capacity,
  showColorSymbols,
  selectedIndex = null,
  validTargetIndices,
  completedIndices,
  justCompletedIndex = null,
  pouringMove = null,
  activePour = null,
  activePours,
  onPourComplete,
  invalidBottleIndex = null,
  hintMove = null,
  reducedMotion = false,
  disabled = false,
  bottleStyleId,
  onBottleTap,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const handlePourDone = useCallback(
    (transferId: number) => {
      onPourComplete?.(transferId);
    },
    [onPourComplete],
  );
  const livePours: readonly ActiveWaterPourTransfer[] = !reducedMotion
    ? activePours && activePours.length > 0
      ? activePours
      : activePour
        ? [activePour]
        : []
    : [];
  const hasLivePour = livePours.length > 0;
  const gradientPrefix = `ws-${useId().replace(/:/g, '')}`;
  const isInteractive = typeof onBottleTap === 'function';
  const compact = containers.length >= 9;
  const pourDirection =
    pouringMove && pouringMove.toIndex < pouringMove.fromIndex ? 'left' : 'right';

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
      data-testid="water-sort-board"
    >
      <PuzzleSvgGradientDefs
        prefix={gradientPrefix}
        mode="water"
        bottleStyleId={bottleStyleId}
      />
      {containers.map((layers, idx) => {
        const hintRole =
          hintMove?.fromIndex === idx
            ? 'from'
            : hintMove?.toIndex === idx
              ? 'to'
              : null;
        const { isSourceGhost: isPourSourceGhost, displayedLayers } =
          getWaterBottleDisplayState(layers, idx, livePours);

        return (
          <WaterBottleSvg
            key={idx}
            bottleIndex={idx}
            layers={displayedLayers}
            accessibleLayers={layers}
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
            isPourSource={!hasLivePour && pouringMove?.fromIndex === idx}
            isPourSourceGhost={isPourSourceGhost}
            isPourTarget={!hasLivePour && pouringMove?.toIndex === idx}
            pourDirection={pourDirection}
            pourAmount={!hasLivePour && pouringMove?.toIndex === idx ? (pouringMove.amount ?? 1) : 1}
            animationKey={!hasLivePour && pouringMove?.toIndex === idx ? (pouringMove.animationKey ?? 0) : 0}
            pourColor={!hasLivePour && pouringMove?.toIndex === idx ? pouringMove.color : null}
            isInvalidTarget={invalidBottleIndex === idx}
            isHinted={hintRole !== null}
            hintRole={hintRole}
            reducedMotion={reducedMotion}
            gradientPrefix={gradientPrefix}
            bottleStyleId={bottleStyleId}
            onSelect={onBottleTap}
          />
        );
      })}
      <WaterPourOverlay
        transfers={livePours}
        boardRef={boardRef}
        showColorSymbols={showColorSymbols}
        gradientPrefix={gradientPrefix}
        bottleStyleId={bottleStyleId}
        onComplete={handlePourDone}
      />
    </div>
  );
});
WaterSortBoardPreview.displayName = 'WaterSortBoardPreview';
