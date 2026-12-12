import React from 'react';
import type { PuzzleColorId } from '../../types/game';
import { BallTubeSvg } from './BallTubeSvg';

interface BallSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
}

export const BallSortBoardPreview: React.FC<BallSortBoardPreviewProps> = ({
  containers,
  capacity,
  showColorSymbols,
}) => {
  return (
    <div
      className="w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center gap-x-4 gap-y-6 sm:gap-x-7 sm:gap-y-8 py-4 sm:py-6 px-2"
      data-testid="ball-sort-board"
    >
      {containers.map((balls, idx) => (
        <BallTubeSvg
          key={idx}
          tubeIndex={idx}
          balls={balls}
          capacity={capacity}
          showColorSymbols={showColorSymbols}
        />
      ))}
    </div>
  );
};
