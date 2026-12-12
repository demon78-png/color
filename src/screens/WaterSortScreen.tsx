import React, { useEffect, useState } from 'react';
import { Info } from 'lucide-react';
import { GameActionDock, type GameActionType } from '../components/game/GameActionDock';
import { GameHudBar } from '../components/game/GameHudBar';
import { PauseMenuModal } from '../components/game/PauseMenuModal';
import { GlassPanel } from '../components/shared/GlassPanel';
import { WaterSortBoardPreview } from '../components/water-sort/WaterSortBoardPreview';
import { getSeededLevelDefinition } from '../progression/levelCatalog';
import type { PuzzleColorId } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface WaterSortScreenProps {
  profile: PlayerProfile;
  onOpenLevelSelect: () => void;
  onOpenSettings: () => void;
  onReturnMainMenu: () => void;
  onPauseStateChange?: (paused: boolean) => void;
}

const ACTION_EXPLANATIONS: Record<GameActionType, string> = {
  undo: 'Undo move history activates with the Water Sort gameplay engine in Milestone 2.',
  restart: 'Level reset activates with the Water Sort gameplay engine in Milestone 2.',
  hint: 'Smart pour hints activate with the Water Sort solver in Milestone 2.',
  extra_container: 'Extra Bottle boost activates in Milestone 2 (playable free without mandatory ads).',
};

export const WaterSortScreen: React.FC<WaterSortScreenProps> = ({
  profile,
  onOpenLevelSelect,
  onOpenSettings,
  onReturnMainMenu,
  onPauseStateChange,
}) => {
  const [paused, setPaused] = useState(false);
  const [actionNotice, setActionNotice] = useState<string>(
    'Milestone 1 Board Layout · Interactive liquid pouring activates in Milestone 2.',
  );

  const currentLevel = profile.progression.water.currentLevel;
  const levelDef = getSeededLevelDefinition('water', currentLevel);

  // Fallback visual preview if user jumps to a level without pre-seeded array
  const previewContainers: PuzzleColorId[][] =
    levelDef.previewContainers ?? [
      ['crimson', 'azure', 'amber', 'emerald'],
      ['emerald', 'crimson', 'azure', 'amber'],
      ['amber', 'emerald', 'crimson', 'azure'],
      ['azure', 'amber', 'emerald', 'crimson'],
      [],
      [],
    ];

  useEffect(() => {
    onPauseStateChange?.(paused);
  }, [paused, onPauseStateChange]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key.toLowerCase() === 'p') {
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleActionSelect = (action: GameActionType) => {
    setActionNotice(ACTION_EXPLANATIONS[action]);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <GameHudBar
        mode="water"
        levelNumber={levelDef.levelNumber}
        difficulty={levelDef.difficulty}
        moves={0}
        coins={profile.coinBalance}
        onOpenPause={() => setPaused(true)}
      />

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 flex flex-col items-center justify-center gap-4 py-2">
        <GlassPanel subtle className="px-4 py-2.5 rounded-2xl flex items-center gap-2.5 max-w-xl w-full">
          <Info className="w-4 h-4 text-sky-300 shrink-0" />
          <p className="text-xs sm:text-sm text-slate-200/90 leading-snug">
            {actionNotice}
          </p>
        </GlassPanel>

        <GlassPanel className="w-full px-3 sm:px-8 py-5 sm:py-8">
          <WaterSortBoardPreview
            containers={previewContainers}
            capacity={levelDef.capacity}
            showColorSymbols={profile.settings.colorblindLabels}
          />
          <div className="text-center text-xs text-slate-300/70 pt-2">
            Seed {levelDef.seed} · {levelDef.containerCount} Bottles · Target Par {levelDef.parMoves} Moves
          </div>
        </GlassPanel>
      </main>

      <GameActionDock mode="water" onActionSelect={handleActionSelect} />

      <PauseMenuModal
        open={paused}
        mode="water"
        levelNumber={levelDef.levelNumber}
        onResume={() => setPaused(false)}
        onRestartPreview={() => {
          setPaused(false);
          setActionNotice(ACTION_EXPLANATIONS.restart);
        }}
        onOpenLevelSelect={() => {
          setPaused(false);
          onOpenLevelSelect();
        }}
        onOpenSettings={() => {
          setPaused(false);
          onOpenSettings();
        }}
        onReturnMainMenu={() => {
          setPaused(false);
          onReturnMainMenu();
        }}
      />
    </div>
  );
};
