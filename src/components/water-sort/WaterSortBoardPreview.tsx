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
  pouringMove = null,
  invalidBottleIndex = null,
  hintMove = null,
  reducedMotion = false,
  disabled = false,
  onBottleTap,
}) => {
  const isInteractive = typeof onBottleTap === 'function';
  const compact = containers.length >= 9;

  return (
    <div
      className="w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center gap-x-2.5 gap-y-5 sm:gap-x-6 sm:gap-y-8 py-4 sm:py-6 px-1 sm:px-2"
      data-testid="water-sort-board"
    >
      {containers.map((layers, idx) => (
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
          isPourSource={pouringMove?.fromIndex === idx}
          isPourTarget={pouringMove?.toIndex === idx}
          pourColor={pouringMove?.toIndex === idx ? pouringMove.color : null}
          isInvalidTarget={invalidBottleIndex === idx}
          isHinted={
            hintMove !== null &&
            (hintMove.fromIndex === idx || hintMove.toIndex === idx)
          }
          reducedMotion={reducedMotion}
          onSelect={onBottleTap}
        />
      ))}
    </div>
  );
};
