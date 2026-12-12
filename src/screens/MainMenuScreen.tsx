import React from 'react';
import {
  Calendar,
  Gift,
  Grid3X3,
  Layers,
  Play,
  Settings,
  Trophy,
  User,
} from 'lucide-react';
import { BallTubeSvg } from '../components/ball-sort/BallTubeSvg';
import { AppLogo } from '../components/shared/AppLogo';
import { CoinDisplay } from '../components/shared/CoinDisplay';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { WaterBottleSvg } from '../components/water-sort/WaterBottleSvg';
import { getModeSummaryStats } from '../progression/levelCatalog';
import type { AppScreen, GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';

interface MainMenuScreenProps {
  profile: PlayerProfile;
  onNavigate: (screen: AppScreen) => void;
  onStartMode: (mode: GameMode) => void;
}

export const MainMenuScreen: React.FC<MainMenuScreenProps> = ({
  profile,
  onNavigate,
  onStartMode,
}) => {
  const waterSummary = getModeSummaryStats(profile.progression.water);
  const ballSummary = getModeSummaryStats(profile.progression.ball);

  const secondaryItems: Array<{
    screen: AppScreen;
    label: string;
    detail: string;
    icon: React.ReactNode;
    milestoneTag?: string;
  }> = [
    {
      screen: 'level_select',
      label: 'Level Selection',
      detail: '500 Water · 500 Ball levels',
      icon: <Grid3X3 className="w-5 h-5 text-sky-300" />,
    },
    {
      screen: 'daily_challenge',
      label: 'Daily Challenge',
      detail: 'Upcoming milestone feature',
      icon: <Calendar className="w-5 h-5 text-amber-300" />,
      milestoneTag: 'Planned',
    },
    {
      screen: 'rewards',
      label: 'Rewards',
      detail: 'Bonus chests & coin gifts',
      icon: <Gift className="w-5 h-5 text-pink-300" />,
      milestoneTag: 'Planned',
    },
    {
      screen: 'achievements',
      label: 'Achievements',
      detail: `${Object.values(profile.achievements).filter((a) => a.unlocked).length} of ${Object.keys(profile.achievements).length} unlocked`,
      icon: <Trophy className="w-5 h-5 text-amber-300" />,
    },
    {
      screen: 'profile',
      label: 'Player Profile',
      detail: profile.displayName,
      icon: <User className="w-5 h-5 text-emerald-300" />,
    },
    {
      screen: 'settings',
      label: 'Settings',
      detail: 'Audio, haptics & accessibility',
      icon: <Settings className="w-5 h-5 text-slate-300" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Game Shell Bar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-4">
        <AppLogo size="md" showTagline />

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <CoinDisplay coins={profile.coinBalance} />

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            aria-label="Open player profile"
            className="inline-flex items-center justify-center w-11 h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <User className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Open settings"
            className="inline-flex items-center justify-center w-11 h-11 rounded-2xl glass-panel-subtle hover:bg-white/15 text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-5 space-y-5">
        {/* Hero Play Banner */}
        <GlassPanel className="p-5 sm:p-7 lg:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs sm:text-sm font-medium text-indigo-300 tracking-wide">
                  Milestone 1 Foundation · Dual Puzzle Architecture
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-tight text-balance">
                  Sort Vivid Liquids &amp; Glossy Spheres
                </h1>
                <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                  Choose between two independent color-sorting puzzle experiences with
                  separate level progression, local player profiles, and offline-ready save storage.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <GameButton
                  variant="primary"
                  data-start="true"
                  onClick={() => onNavigate('mode_select')}
                  className="px-7 py-3.5 text-base font-semibold"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Play
                </GameButton>

                <GameButton
                  variant="secondary"
                  onClick={() => onNavigate('mode_select')}
                >
                  <Layers className="w-4 h-4" />
                  Select Mode
                </GameButton>
              </div>
            </div>

            {/* Visual Centerpiece Showcase */}
            <div className="lg:col-span-5 flex items-end justify-center gap-3 sm:gap-5 py-2">
              <WaterBottleSvg
                bottleIndex={0}
                layers={['crimson', 'amber', 'emerald', 'azure']}
                showColorSymbols={profile.settings.colorblindLabels}
                compact
              />
              <WaterBottleSvg
                bottleIndex={1}
                layers={['azure', 'emerald', 'amber', 'crimson']}
                showColorSymbols={profile.settings.colorblindLabels}
                compact
              />
              <div className="w-px h-28 bg-white/10 self-center hidden sm:block" aria-hidden="true" />
              <BallTubeSvg
                tubeIndex={0}
                balls={['violet', 'teal', 'gold', 'coral']}
                showColorSymbols={profile.settings.colorblindLabels}
                compact
              />
              <BallTubeSvg
                tubeIndex={1}
                balls={['coral', 'gold', 'teal', 'violet']}
                showColorSymbols={profile.settings.colorblindLabels}
                compact
              />
            </div>
          </div>
        </GlassPanel>

        {/* Two Featured Game Modes */}
        <section aria-labelledby="modes-heading" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 id="modes-heading" className="font-display text-lg sm:text-xl font-bold text-white">
              Game Modes
            </h2>
            <span className="text-xs sm:text-sm text-slate-300/75">
              Independent Progression
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {/* Water Sort Mode Card */}
            <GlassPanel className="p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Water Sort
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Sort colored liquids into their matching bottles.
                  </p>
                  <div className="text-xs text-slate-300/80 flex flex-wrap items-center gap-2 pt-1">
                    <span>Level {profile.progression.water.currentLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {waterSummary.completedCount} / {profile.progression.water.totalConfiguredLevels} Completed
                    </span>
                  </div>
                </div>

                <div className="flex items-end gap-1.5 shrink-0">
                  <WaterBottleSvg
                    bottleIndex={0}
                    layers={['azure', 'azure', 'crimson', 'amber']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    compact
                  />
                  <WaterBottleSvg
                    bottleIndex={1}
                    layers={['emerald', 'emerald', 'emerald']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    compact
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <GameButton
                  variant="cyan"
                  fullWidth
                  onClick={() => onStartMode('water')}
                >
                  <Play className="w-4 h-4 fill-current" />
                  Open Water Sort
                </GameButton>
              </div>
            </GlassPanel>

            {/* Ball Sort Mode Card */}
            <GlassPanel className="p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 min-w-0">
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                    Ball Sort
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Sort matching colored balls into their correct tubes.
                  </p>
                  <div className="text-xs text-slate-300/80 flex flex-wrap items-center gap-2 pt-1">
                    <span>Level {profile.progression.ball.currentLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {ballSummary.completedCount} / {profile.progression.ball.totalConfiguredLevels} Completed
                    </span>
                  </div>
                </div>

                <div className="flex items-end gap-1.5 shrink-0">
                  <BallTubeSvg
                    tubeIndex={0}
                    balls={['violet', 'gold', 'teal', 'coral']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    compact
                  />
                  <BallTubeSvg
                    tubeIndex={1}
                    balls={['coral', 'coral', 'coral']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    compact
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <GameButton
                  variant="violet"
                  fullWidth
                  onClick={() => onStartMode('ball')}
                >
                  <Play className="w-4 h-4 fill-current" />
                  Open Ball Sort
                </GameButton>
              </div>
            </GlassPanel>
          </div>
        </section>

        {/* Secondary Hub Navigation */}
        <section aria-labelledby="hub-heading" className="space-y-3 pb-6">
          <h2 id="hub-heading" className="font-display text-lg sm:text-xl font-bold text-white px-1">
            Explore &amp; Progression
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {secondaryItems.map((item) => (
              <button
                key={item.screen}
                type="button"
                onClick={() => onNavigate(item.screen)}
                className="text-left glass-panel-subtle hover:bg-white/10 rounded-2xl p-4 min-h-[72px] flex items-center gap-3.5 transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
              >
                <div className="w-11 h-11 rounded-2xl bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-base text-white truncate">
                      {item.label}
                    </span>
                    {item.milestoneTag && (
                      <span className="text-[11px] font-medium text-indigo-300 shrink-0">
                        {item.milestoneTag}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300/75 truncate mt-0.5">
                    {item.detail}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
