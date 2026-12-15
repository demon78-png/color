import React from 'react';
import type { PuzzleColorId } from '../../types/game';
import { WaterBottleSvg } from './WaterBottleSvg';

export interface ActivePourAnimation {
  fromIndex: number;
  toIndex: number;
  color: PuzzleColorId;
}

interface WaterSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
  selectedIndex?: number | null;
  completedIndices?: boolean[];
  justCompletedIndex?: number | null;
  pouringMove?: ActivePourAnimation | null;
  invalidBottleIndex?: number | null;
  hintMove?: { fromIndex: number; toIndex: number } | null;
  reducedMotion?: boolean;
  disabled?: boolean;
  onBottleTap?: (bottleIndex: number) => void;
}

export const WaterSortBoardPreview: React.FC<WaterSortBoardPreviewProps> = ({
  containers,
  capacity,
  showColorSymbols,
  selectedIndex = null,
  completedIndices,
  justCompletedIndex = null,
  pouringMove = null,
  invalidBottleIndex = null,
  hintMove = null,
  reducedMotion = false,
  disabled = false,
  onBottleTap,
}) => {
  const isInteractive = typeof onBottleTap === 'function';
  const compact = containers.length >= 9;
  const pourDirection =
    pouringMove && pouringMove.toIndex < pouringMove.fromIndex ? 'left' : 'right';

  return (
    <div
      className={`w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center px-1 sm:px-2 ${
        compact
          ? 'gap-x-2 gap-y-4 sm:gap-x-5 sm:gap-y-7 py-3 sm:py-5'
          : 'gap-x-2.5 gap-y-7 sm:gap-x-6 sm:gap-y-9 py-5 sm:py-6'
      }`}
      data-testid="water-sort-board"
    >
      {containers.map((layers, idx) => {
        const hintRole =
          hintMove?.fromIndex === idx
            ? 'from'
            : hintMove?.toIndex === idx
              ? 'to'
              : null;

        return (
          <WaterBottleSvg
            key={idx}
            bottleIndex={idx}
            layers={layers}
            capacity={capacity}
            compact={compact}
            showColorSymbols={showColorSymbols}
            interactive={isInteractive}
            disabled={disabled}
            isSelected={selectedIndex === idx}
            isCompleted={Boolean(completedIndices?.[idx])}
            justCompleted={justCompletedIndex === idx}
            isPourSource={pouringMove?.fromIndex === idx}
            isPourTarget={pouringMove?.toIndex === idx}
            pourDirection={pourDirection}
            pourColor={pouringMove?.toIndex === idx ? pouringMove.color : null}
            isInvalidTarget={invalidBottleIndex === idx}
            isHinted={hintRole !== null}
            hintRole={hintRole}
            reducedMotion={reducedMotion}
            onSelect={onBottleTap}
          />
        );
      })}
    </div>
  );
};
