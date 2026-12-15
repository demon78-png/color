import React from 'react';
import type { PuzzleColorId } from '../../types/game';
import { BallTubeSvg } from './BallTubeSvg';

interface BallSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
  selectedIndex?: number | null;
  completedIndices?: boolean[];
  justCompletedIndex?: number | null;
  movedToIndex?: number | null;
  invalidTubeIndex?: number | null;
  hintMove?: { fromIndex: number; toIndex: number } | null;
  reducedMotion?: boolean;
  disabled?: boolean;
  onTubeTap?: (tubeIndex: number) => void;
}

export const BallSortBoardPreview: React.FC<BallSortBoardPreviewProps> = ({
  containers,
  capacity,
  showColorSymbols,
  selectedIndex = null,
  completedIndices,
  justCompletedIndex = null,
  movedToIndex = null,
  invalidTubeIndex = null,
  hintMove = null,
  reducedMotion = false,
  disabled = false,
  onTubeTap,
}) => {
  const isInteractive = typeof onTubeTap === 'function';
  const compact = containers.length >= 9;

  return (
    <div
      className={`w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center px-1 sm:px-2 ${
        compact
          ? 'gap-x-2 gap-y-4 sm:gap-x-5 sm:gap-y-7 py-3 sm:py-5'
          : 'gap-x-2.5 gap-y-7 sm:gap-x-6 sm:gap-y-9 py-5 sm:py-6'
      }`}
      data-testid="ball-sort-board"
    >
      {containers.map((balls, idx) => {
        const hintRole =
          hintMove?.fromIndex === idx
            ? 'from'
            : hintMove?.toIndex === idx
              ? 'to'
              : null;

        return (
          <BallTubeSvg
            key={idx}
            tubeIndex={idx}
            balls={balls}
            capacity={capacity}
            compact={compact}
            showColorSymbols={showColorSymbols}
            interactive={isInteractive}
            disabled={disabled}
            isSelected={selectedIndex === idx}
            isCompleted={Boolean(completedIndices?.[idx])}
            justCompleted={justCompletedIndex === idx}
            isMoveTarget={movedToIndex === idx}
            isInvalidTarget={invalidTubeIndex === idx}
            isHinted={hintRole !== null}
            hintRole={hintRole}
            reducedMotion={reducedMotion}
            onSelect={onTubeTap}
          />
        );
      })}
    </div>
  );
};
