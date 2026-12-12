import React from 'react';
import type { PuzzleColorId } from '../../types/game';
import { WaterBottleSvg } from './WaterBottleSvg';

interface WaterSortBoardPreviewProps {
  containers: PuzzleColorId[][];
  capacity: number;
  showColorSymbols: boolean;
}

export const WaterSortBoardPreview: React.FC<WaterSortBoardPreviewProps> = ({
  containers,
  capacity,
  showColorSymbols,
}) => {
  return (
    <div
      className="w-full max-w-3xl mx-auto flex flex-wrap items-end justify-center gap-x-4 gap-y-6 sm:gap-x-7 sm:gap-y-8 py-4 sm:py-6 px-2"
      data-testid="water-sort-board"
    >
      {containers.map((layers, idx) => (
        <WaterBottleSvg
          key={idx}
          bottleIndex={idx}
          layers={layers}
          capacity={capacity}
          showColorSymbols={showColorSymbols}
        />
      ))}
    </div>
  );
};
