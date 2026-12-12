import React from 'react';
import type { PuzzleColorId } from '../../types/game';
import { BallTubeSvg } from './BallTubeSvg';

interface BallSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
  selectedIndex?: number | null;
  completedIndices?: boolean[];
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
      className="w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center gap-x-2.5 gap-y-5 sm:gap-x-6 sm:gap-y-8 py-4 sm:py-6 px-1 sm:px-2"
      data-testid="ball-sort-board"
    >
      {containers.map((balls, idx) => (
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
          isMoveTarget={movedToIndex === idx}
          isInvalidTarget={invalidTubeIndex === idx}
          isHinted={
            hintMove !== null &&
            (hintMove.fromIndex === idx || hintMove.toIndex === idx)
          }
          reducedMotion={reducedMotion}
          onSelect={onTubeTap}
        />
      ))}
    </div>
  );
};
