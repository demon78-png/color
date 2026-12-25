import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Coins,
  Flame,
  Gift,
  Grid3X3,
  Infinity as InfinityIcon,
  Layers,
  Play,
  Settings,
  Sparkles,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { BallTubeSvg } from '../components/ball-sort/BallTubeSvg';
import { PlayerAvatar } from '../components/profile/PlayerAvatar';
import { AppLogo } from '../components/shared/AppLogo';
import { CoinDisplay } from '../components/shared/CoinDisplay';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { IconButton } from '../components/shared/IconButton';
import { ProgressBar } from '../components/shared/ProgressBar';
import { PuzzleSvgGradientDefs } from '../components/shared/PuzzleSvgGradientDefs';
import { StatusBadge } from '../components/shared/StatusBadge';
import { WaterBottleSvg } from '../components/water-sort/WaterBottleSvg';
import { getPlayerLevelProgress } from '../profile/playerProgressionService';
import {
  getCosmeticLookups,
  resolveCustomizationWithUnlocks,
} from '../profile/profileCustomization';
import { getClaimableMasterySummary, getLevelMasterySummary } from '../profile/levelMastery';
import { computeProfileStatisticsSummary } from '../profile/profileStatistics';
import { getModeSummaryStats } from '../progression/levelCatalog';
import {
  getDailyChallengeStatus,
  getMsUntilNextLocalMidnight,
  parseLocalDateKeyAtNoon,
} from '../rewards/dailyChallengeService';
import { getDailyRewardStatus, getLocalDateKey } from '../rewards/dailyRewardsService';
import { getEndlessModeState } from '../endless/endlessService';
import { getStarChestsOverview } from '../rewards/starChestService';
import { getWeeklyChallengeStatus } from '../rewards/weeklyChallengeService';
import type { AppScreen, GameMode } from '../types/game';
import type { PlayerProfile } from '../types/profile';
import { formatNumber } from '../utils/format';

interface MainMenuScreenProps {
  profile: PlayerProfile;
  onNavigate: (screen: AppScreen) => void;
  onStartMode: (mode: GameMode) => void;
  onToggleMasterMute: () => void;
}

export const MainMenuScreen: React.FC<MainMenuScreenProps> = ({
  profile,
  onNavigate,
  onStartMode,
  onToggleMasterMute,
}) => {
  const [todayDateKey, setTodayDateKey] = useState<string>(() => getLocalDateKey());

  useEffect(() => {
    const syncTodayKey = () => {
      const latestKey = getLocalDateKey();
      setTodayDateKey((prev) => (prev === latestKey ? prev : latestKey));
    };

    const delayMs = Math.min(getMsUntilNextLocalMidnight() + 50, 2_147_483_647);
    const midnightTimer = window.setTimeout(syncTodayKey, delayMs);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncTodayKey();
      }
    };

    window.addEventListener('focus', syncTodayKey);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.clearTimeout(midnightTimer);
      window.removeEventListener('focus', syncTodayKey);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [todayDateKey]);

  const activeNowDate = parseLocalDateKeyAtNoon(todayDateKey) ?? new Date();
  const waterSummary = getModeSummaryStats(profile.progression.water);
  const ballSummary = getModeSummaryStats(profile.progression.ball);
  const stats = computeProfileStatisticsSummary(profile, activeNowDate);

  const dailyStatus = getDailyRewardStatus(profile, activeNowDate);
  const dailyChallengeStatus = getDailyChallengeStatus(profile, activeNowDate);
  const weeklyChallengeStatus = getWeeklyChallengeStatus(profile, activeNowDate);
  const weeklyClaimableCount =
    weeklyChallengeStatus.objectives.filter((o) => o.canClaim).length +
    (weeklyChallengeStatus.canClaimAllClear ? 1 : 0);
  const starChests = getStarChestsOverview(profile);
  const playerLevelInfo = getPlayerLevelProgress(profile.xpProgression?.totalXp ?? 0);
  const resolvedCustomization = resolveCustomizationWithUnlocks(
    profile,
    profile.customization,
  );
  const cosmeticLookups = getCosmeticLookups(resolvedCustomization);
  const playerTitleName = cosmeticLookups.title?.name ?? 'Puzzle Explorer';
  const playerTitleToneClass = cosmeticLookups.title?.toneClass ?? 'text-indigo-200';

  const rewardsReadyCount =
    (dailyStatus.canClaim ? 1 : 0) + starChests.claimableCount;
  const masterMuted = profile.settings.masterMuted;
  const activeModeLabel =
    profile.activeMode === 'water' ? 'Water Sort' : 'Ball Sort';
  const activeModeLevel = profile.progression[profile.activeMode].currentLevel;

  const quickNavItems: Array<{
    screen: AppScreen;
    testId: string;
    label: string;
    detail: string;
    icon: React.ReactNode;
    iconToneClass: string;
    badgeLabel?: string;
    badgeTone?: 'ready' | 'accent';
  }> = [
    {
      screen: 'level_select',
      testId: 'quick-nav-levels',
      label: 'Level Selection',
      detail: `${stats.totalLevelsCompleted} / ${stats.totalLevelsAvailable} solved`,
      icon: <Grid3X3 className="w-5 h-5 text-sky-300" />,
      iconToneClass: 'bg-sky-500/12 border-sky-400/20',
    },
    {
      screen: 'rewards',
      testId: 'quick-nav-rewards',
      label: 'Rewards & Shop',
      detail:
        rewardsReadyCount > 0
          ? `${rewardsReadyCount} reward${rewardsReadyCount === 1 ? '' : 's'} ready`
          : `Day ${dailyStatus.currentDayNumber} · Boosters`,
      icon: <Gift className="w-5 h-5 text-pink-300" />,
      iconToneClass: 'bg-pink-500/12 border-pink-400/20',
      badgeLabel: rewardsReadyCount > 0 ? 'Ready' : undefined,
      badgeTone: 'ready',
    },
    {
      screen: 'achievements',
      testId: 'quick-nav-achievements',
      label: 'Achievements',
      detail: `${stats.achievementsUnlocked} of ${stats.achievementsTotal} unlocked`,
      icon: <Trophy className="w-5 h-5 text-amber-300" />,
      iconToneClass: 'bg-amber-500/12 border-amber-400/20',
    },
    {
      screen: 'profile',
      testId: 'quick-nav-profile',
      label: 'Player Profile',
      detail: `Lv. ${playerLevelInfo.level} · ${playerTitleName}`,
      icon: <User className="w-5 h-5 text-emerald-300" />,
      iconToneClass: 'bg-emerald-500/12 border-emerald-400/20',
    },
    {
      screen: 'settings',
      testId: 'quick-nav-settings',
      label: 'Settings',
      detail: masterMuted ? 'Muted · Accessibility & save' : 'Audio, haptics & save',
      icon: <Settings className="w-5 h-5 text-slate-200" />,
      iconToneClass: 'bg-white/[0.07] border-white/12',
    },
  ];

  return (
    <div className="flex-1 flex flex-col">
      {/* A. Clean Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-2.5 flex items-center justify-between gap-3">
        <AppLogo size="md" showTagline />

        <div className="flex items-center gap-2 shrink-0">
          <CoinDisplay coins={profile.coinBalance} />

          <IconButton
            variant={masterMuted ? 'danger' : 'surface'}
            size="md"
            silent
            onClick={() => {
              if (masterMuted) {
                soundService.configure({ masterMuted: false });
                soundService.play('tap');
              }
              onToggleMasterMute();
            }}
            aria-label={masterMuted ? 'Unmute all audio (M)' : 'Mute all audio (M)'}
            aria-pressed={masterMuted}
            data-testid="menu-mute-toggle"
          >
            {masterMuted ? (
              <VolumeX className="w-5 h-5" />
            ) : (
              <Volume2 className="w-5 h-5" />
            )}
          </IconButton>

          <IconButton
            variant="surface"
            size="md"
            onClick={() => onNavigate('settings')}
            aria-label="Open settings"
            data-testid="menu-settings-btn"
          >
            <Settings className="w-5 h-5" />
          </IconButton>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-3 sm:py-4 space-y-5 pb-8 animate-screen-enter">
        {/* Shared SVG defs for Hero and Mode previews */}
        <PuzzleSvgGradientDefs prefix="menu-hero-w" mode="water" />
        <PuzzleSvgGradientDefs prefix="menu-hero-b" mode="ball" />

        {/* B. Hero Continue Banner + Player Profile Panel */}
        <section
          aria-label="Player overview and quick start"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch"
        >
          {/* Primary Play Hero */}
          <GlassPanel className="lg:col-span-7 p-5 sm:p-6 lg:p-7 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-5">
              <div className="space-y-2.5 min-w-0 flex-1">
                <p className="text-xs sm:text-sm font-medium text-indigo-300/90">
                  Dual Sorting Collection · 1,000 Seeded Levels
                </p>
                <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.2rem] font-bold text-white tracking-tight leading-[1.15] text-balance">
                  Sort Vivid Liquids &amp; Glossy Spheres
                </h1>
                <p className="text-sm text-slate-300/90 max-w-lg leading-relaxed">
                  Relaxing tactile puzzles across Water Sort and Ball Sort with independent
                  level progression and offline-ready local saves.
                </p>
              </div>

              {/* Compact Dual Artwork (Desktop / Tablet) */}
              <div
                className="hidden sm:flex items-end gap-2 shrink-0 pt-1"
                aria-hidden="true"
              >
                <WaterBottleSvg
                  bottleIndex={0}
                  layers={['crimson', 'amber', 'emerald', 'azure']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="menu-hero-w"
                  compact
                />
                <BallTubeSvg
                  tubeIndex={0}
                  balls={['violet', 'teal', 'gold', 'coral']}
                  showColorSymbols={profile.settings.colorblindLabels}
                  gradientPrefix="menu-hero-b"
                  compact
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <GameButton
                variant="primary"
                size="lg"
                data-start="true"
                data-testid="menu-play-direct"
                onClick={() => onStartMode(profile.activeMode)}
                className="font-semibold flex-1 sm:flex-initial"
              >
                <Play className="w-4 h-4 fill-current shrink-0" />
                <span>
                  Play {activeModeLabel} · Lvl {activeModeLevel}
                </span>
              </GameButton>

              <GameButton
                variant="secondary"
                size="md"
                data-testid="menu-select-mode"
                onClick={() => onNavigate('mode_select')}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Select Mode</span>
              </GameButton>
            </div>
          </GlassPanel>

          {/* B. Player Profile Panel */}
          <GlassPanel
            className={`lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4 relative overflow-hidden ${cosmeticLookups.background.bannerClass}`}
            data-testid="menu-profile-panel"
          >
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                <PlayerAvatar
                  avatarId={resolvedCustomization.avatarId}
                  frameId={resolvedCustomization.frameId}
                  level={playerLevelInfo.level}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h2
                      className="font-display text-base sm:text-xl font-bold text-white truncate"
                      data-testid="menu-profile-name"
                    >
                      {profile.displayName}
                    </h2>
                  </div>
                  <p
                    className={`text-xs font-semibold truncate ${playerTitleToneClass}`}
                  >
                    {playerTitleName}
                  </p>
                </div>
              </div>

              <GameButton
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('profile')}
                data-testid="menu-open-profile-btn"
                className="shrink-0 px-2.5 sm:px-3"
              >
                <span>Profile</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </GameButton>
            </div>

            {/* XP Progress */}
            <div className="rounded-xl bg-black/20 border border-white/10 px-3.5 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-200 flex items-center gap-1.5">
                  <Sparkles className={`w-3.5 h-3.5 ${cosmeticLookups.theme.accentTextClass}`} />
                  <span data-testid="menu-profile-level">
                    Player Level {playerLevelInfo.level}
                  </span>
                </span>
                <span
                  className="font-mono-num text-slate-300"
                  data-testid="menu-profile-xp"
                >
                  {playerLevelInfo.isMaxLevel
                    ? 'Max Level'
                    : `${formatNumber(playerLevelInfo.xpIntoCurrentLevel)} / ${formatNumber(playerLevelInfo.xpRequiredForNextLevel)} XP`}
                </span>
              </div>
              <ProgressBar
                value={playerLevelInfo.progressPercent}
                max={100}
                label="Player XP progress"
                barClassName={cosmeticLookups.theme.xpBarClass}
                size="sm"
              />
            </div>

            {/* Concise Profile Ledger */}
            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200/90 font-mono-num">
              <span className="inline-flex items-center gap-1.5 text-amber-200 font-semibold">
                <Coins className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                {formatNumber(profile.coinBalance)} coins
              </span>
              <span className="text-slate-300">
                {formatNumber(stats.totalStarsEarned)} ★ · {stats.totalLevelsCompleted} solved
              </span>
            </div>
          </GlassPanel>
        </section>

        {/* C. Game Mode Selection */}
        <section aria-labelledby="modes-heading" className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 id="modes-heading" className="font-display text-lg sm:text-xl font-bold text-white">
              Game Modes
            </h2>
            <span className="text-xs sm:text-sm text-slate-300/75">
              Independent Progression
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {/* Water Sort Mode Card */}
            <GlassPanel
              interactive
              className="p-5 sm:p-6 flex flex-col justify-between gap-5 border-sky-400/18 hover:border-sky-300/35"
              data-testid="menu-mode-water"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                      Water Sort
                    </h3>
                    {profile.activeMode === 'water' && (
                      <StatusBadge tone="success">Active</StatusBadge>
                    )}
                  </div>
                  <p className="text-sm text-slate-300/90 leading-relaxed">
                    Pour matching liquid layers between glass bottles until each bottle holds a single color.
                  </p>
                  <div className="text-xs text-slate-300/85 flex flex-wrap items-center gap-2 pt-0.5 font-mono-num">
                    <span>Level {profile.progression.water.currentLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {waterSummary.completedCount} / {profile.progression.water.totalConfiguredLevels}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-200">{waterSummary.totalStars} ★</span>
                  </div>
                </div>

                <div className="flex items-end gap-1.5 shrink-0 pt-1" aria-hidden="true">
                  <WaterBottleSvg
                    bottleIndex={0}
                    layers={['azure', 'azure', 'crimson', 'amber']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    gradientPrefix="menu-hero-w"
                    compact
                  />
                  <WaterBottleSvg
                    bottleIndex={1}
                    layers={['emerald', 'emerald', 'emerald', 'emerald']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    gradientPrefix="menu-hero-w"
                    compact
                  />
                </div>
              </div>

              <div className="space-y-3">
                <ProgressBar
                  value={waterSummary.completedCount}
                  max={profile.progression.water.totalConfiguredLevels}
                  label="Water Sort completion progress"
                  barClassName="bg-gradient-to-r from-sky-400 to-cyan-300"
                  size="xs"
                />
                <GameButton
                  variant="cyan"
                  fullWidth
                  data-testid="menu-play-water"
                  onClick={() => onStartMode('water')}
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Open Water Sort</span>
                </GameButton>
              </div>
            </GlassPanel>

            {/* Ball Sort Mode Card */}
            <GlassPanel
              interactive
              className="p-5 sm:p-6 flex flex-col justify-between gap-5 border-purple-400/18 hover:border-purple-300/35"
              data-testid="menu-mode-ball"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                      Ball Sort
                    </h3>
                    {profile.activeMode === 'ball' && (
                      <StatusBadge tone="accent">Active</StatusBadge>
                    )}
                  </div>
                  <p className="text-sm text-slate-300/90 leading-relaxed">
                    Lift and drop glossy spheres one ball at a time into matching or empty vertical tubes.
                  </p>
                  <div className="text-xs text-slate-300/85 flex flex-wrap items-center gap-2 pt-0.5 font-mono-num">
                    <span>Level {profile.progression.ball.currentLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {ballSummary.completedCount} / {profile.progression.ball.totalConfiguredLevels}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-200">{ballSummary.totalStars} ★</span>
                  </div>
                </div>

                <div className="flex items-end gap-1.5 shrink-0 pt-1" aria-hidden="true">
                  <BallTubeSvg
                    tubeIndex={0}
                    balls={['violet', 'gold', 'teal', 'coral']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    gradientPrefix="menu-hero-b"
                    compact
                  />
                  <BallTubeSvg
                    tubeIndex={1}
                    balls={['coral', 'coral', 'coral', 'coral']}
                    showColorSymbols={profile.settings.colorblindLabels}
                    gradientPrefix="menu-hero-b"
                    compact
                  />
                </div>
              </div>

              <div className="space-y-3">
                <ProgressBar
                  value={ballSummary.completedCount}
                  max={profile.progression.ball.totalConfiguredLevels}
                  label="Ball Sort completion progress"
                  barClassName="bg-gradient-to-r from-purple-400 to-fuchsia-400"
                  size="xs"
                />
                <GameButton
                  variant="violet"
                  fullWidth
                  data-testid="menu-play-ball"
                  onClick={() => onStartMode('ball')}
                >
                  <Play className="w-4 h-4 fill-current shrink-0" />
                  <span>Open Ball Sort</span>
                </GameButton>
              </div>
            </GlassPanel>
          </div>

          {/* Compact Endless Mode & Level Mastery Entries */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(() => {
            const endless = getEndlessModeState(profile);
            const hasActive = Boolean(endless.water.activeRun || endless.ball.activeRun);
            return (
              <button
                type="button"
                onClick={() => {
                  soundService.play('tap');
                  onNavigate('endless_mode');
                }}
                data-testid="menu-endless-mode-btn"
                className="w-full min-h-[48px] rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] hover:bg-emerald-500/[0.12] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
                    <InfinityIcon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm sm:text-base font-bold text-white">
                        Endless Mode
                      </span>
                      {hasActive && <StatusBadge tone="ready">Run Active</StatusBadge>}
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-300/85 font-mono-num truncate">
                      Water best {endless.water.bestStreak} · Ball best {endless.ball.bestStreak}
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-200/80 shrink-0" aria-hidden="true" />
              </button>
            );
          })()}

          {(() => {
            const mastery = getLevelMasterySummary(profile);
            const claimable = getClaimableMasterySummary(profile);
            return (
              <button
                type="button"
                onClick={() => {
                  soundService.play('tap');
                  onNavigate('level_mastery');
                }}
                data-testid="menu-level-mastery-btn"
                className="w-full min-h-[48px] rounded-2xl border border-amber-400/20 bg-amber-500/[0.06] hover:bg-amber-500/[0.12] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300 shrink-0">
                    <Award className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm sm:text-base font-bold text-white">
                        Level Mastery
                      </span>
                      {claimable.claimableCount > 0 && (
                        <StatusBadge tone="ready">{claimable.claimableCount} ready</StatusBadge>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-300/85 font-mono-num truncate">
                      B {mastery.totalBronze} · S {mastery.totalSilver} · G {mastery.totalGold} ({mastery.totalTiersEarned} earned)
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-amber-200/80 shrink-0" aria-hidden="true" />
              </button>
            );
          })()}
          </div>
        </section>

        {/* D & E. Daily Challenge Card + Concise Progress Summary */}
        <section
          aria-label="Daily Challenge and Progress Summary"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch"
        >
          {/* D. Prominent Daily Challenge Card */}
          <GlassPanel
            className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4 border-amber-400/18"
            data-testid="menu-daily-challenge"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/25 flex items-center justify-center text-amber-300 shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                      Daily Challenge
                    </h2>
                    <StatusBadge
                      tone={dailyChallengeStatus.completedToday ? 'success' : 'ready'}
                      icon={
                        dailyChallengeStatus.completedToday ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : undefined
                      }
                    >
                      {dailyChallengeStatus.completedToday ? 'Completed' : 'Ready Today'}
                    </StatusBadge>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300/90">
                    Today’s featured mode:{' '}
                    <span className="font-semibold text-white">
                      {dailyChallengeStatus.mode === 'water' ? 'Water Sort' : 'Ball Sort'}
                    </span>{' '}
                    <span aria-hidden="true">·</span>{' '}
                    <span className="font-mono-num text-amber-200 font-semibold">
                      +{dailyChallengeStatus.rewardCoins} coins
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-mono-num text-amber-200 shrink-0">
                <Flame className="w-4 h-4 text-amber-300" aria-hidden="true" />
                <span>{dailyChallengeStatus.streakCount}d streak</span>
                <span className="text-slate-400">
                  (Best {dailyChallengeStatus.bestStreak}d)
                </span>
              </div>
            </div>

            {/* 7-Day Activity Strip + CTA */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10">
              <div
                className="flex items-center gap-1.5"
                aria-label="Last 7 days Daily Challenge status"
              >
                {dailyChallengeStatus.recentDays.map((day) => (
                  <div
                    key={day.dateKey}
                    title={`${day.weekdayShort} ${day.dayOfMonth}: ${
                      day.completed ? 'Completed' : day.isToday ? 'Today' : 'Missed'
                    }`}
                    className={`w-8 h-9 rounded-xl border flex flex-col items-center justify-center text-[10px] font-mono-num ${
                      day.completed
                        ? 'bg-emerald-500/18 border-emerald-400/35 text-emerald-200'
                        : day.isToday
                          ? 'bg-amber-500/16 border-amber-300/45 text-amber-100'
                          : 'bg-white/[0.04] border-white/10 text-slate-400'
                    }`}
                  >
                    <span>{day.weekdayShort.slice(0, 1)}</span>
                    <span className="font-semibold">{day.dayOfMonth}</span>
                  </div>
                ))}
              </div>

              <GameButton
                variant={dailyChallengeStatus.completedToday ? 'secondary' : 'primary'}
                size="md"
                data-testid="menu-daily-challenge-btn"
                onClick={() => onNavigate('daily_challenge')}
                className="shrink-0"
              >
                <Calendar className="w-4 h-4 shrink-0" />
                <span>
                  {dailyChallengeStatus.completedToday
                    ? 'View Daily Challenge'
                    : 'Play Daily Challenge'}
                </span>
              </GameButton>
            </div>

            {/* Compact Weekly Challenges Entry */}
            <button
              type="button"
              onClick={() => {
                soundService.play('tap');
                onNavigate('weekly_challenge');
              }}
              data-testid="menu-weekly-challenge-btn"
              className="w-full min-h-[44px] rounded-xl border border-indigo-400/20 bg-indigo-500/[0.08] hover:bg-indigo-500/[0.15] px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <CalendarRange className="w-4 h-4 text-indigo-300 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-white">
                      Weekly Challenges
                    </span>
                    <span className="text-[11px] font-mono-num text-indigo-200/90">
                      {weeklyChallengeStatus.completedCount}/{weeklyChallengeStatus.totalObjectives}
                    </span>
                    {weeklyClaimableCount > 0 && (
                      <StatusBadge tone="ready">
                        {weeklyClaimableCount} ready
                      </StatusBadge>
                    )}
                    {weeklyChallengeStatus.allClearClaimed && (
                      <StatusBadge tone="success">Cleared</StatusBadge>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300/85 truncate">
                    Up to {weeklyChallengeStatus.maxWeeklyReward.coins} coins · {weeklyChallengeStatus.maxWeeklyReward.xp} XP · {weeklyChallengeStatus.maxWeeklyReward.boosterCount} boosters
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
            </button>
          </GlassPanel>

          {/* E. Concise Progress Summary */}
          <GlassPanel
            className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-4"
            data-testid="menu-progress-summary"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/25 flex items-center justify-center text-indigo-300 shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Progress Summary
                </h2>
              </div>
              <span className="font-mono-num text-xs font-semibold text-slate-200 shrink-0">
                {stats.totalLevelsCompleted} / {stats.totalLevelsAvailable} Solved
              </span>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Water Sort</span>
                  <span className="font-mono-num text-sky-200">
                    {stats.waterLevelsCompleted} / {stats.waterTotalLevels}
                  </span>
                </div>
                <ProgressBar
                  value={stats.waterLevelsCompleted}
                  max={stats.waterTotalLevels}
                  label="Water Sort overall levels completed"
                  barClassName="bg-gradient-to-r from-sky-400 to-cyan-300"
                  size="xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Ball Sort</span>
                  <span className="font-mono-num text-purple-200">
                    {stats.ballLevelsCompleted} / {stats.ballTotalLevels}
                  </span>
                </div>
                <ProgressBar
                  value={stats.ballLevelsCompleted}
                  max={stats.ballTotalLevels}
                  label="Ball Sort overall levels completed"
                  barClassName="bg-gradient-to-r from-purple-400 to-fuchsia-400"
                  size="xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">Achievements</span>
                  <span className="font-mono-num text-amber-200">
                    {stats.achievementsUnlocked} / {stats.achievementsTotal}
                  </span>
                </div>
                <ProgressBar
                  value={stats.achievementsUnlocked}
                  max={stats.achievementsTotal}
                  label="Achievements unlocked"
                  barClassName="bg-gradient-to-r from-amber-400 to-orange-400"
                  size="xs"
                />
              </div>
            </div>
          </GlassPanel>
        </section>

        {/* F. Quick Navigation */}
        <section
          aria-labelledby="hub-heading"
          className="space-y-3"
          data-testid="menu-quick-nav"
        >
          <h2 id="hub-heading" className="font-display text-lg sm:text-xl font-bold text-white px-0.5">
            Explore &amp; Quick Navigation
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {quickNavItems.map((item) => (
              <button
                key={item.screen}
                type="button"
                data-testid={item.testId}
                onClick={() => {
                  soundService.play('tap');
                  onNavigate(item.screen);
                }}
                className="text-left glass-panel-subtle surface-card-interactive hover:bg-white/[0.09] rounded-2xl p-3.5 min-h-[72px] flex items-center justify-between gap-3 lg:flex-col lg:items-stretch lg:justify-between lg:gap-3 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b1a] cursor-pointer"
              >
                <div className="flex items-center gap-3 lg:justify-between lg:w-full min-w-0 flex-1 lg:flex-initial">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${item.iconToneClass}`}
                  >
                    {item.icon}
                  </div>
                  <div className="min-w-0 flex-1 lg:hidden">
                    <span className="font-display font-semibold text-sm text-white block truncate">
                      {item.label}
                    </span>
                    <p className="text-xs text-slate-300/80 truncate mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                  {item.badgeLabel && (
                    <StatusBadge
                      tone={item.badgeTone ?? 'ready'}
                      className="shrink-0"
                    >
                      {item.badgeLabel}
                    </StatusBadge>
                  )}
                </div>

                <div className="hidden lg:block min-w-0">
                  <span className="font-display font-semibold text-sm text-white block truncate">
                    {item.label}
                  </span>
                  <p className="text-xs text-slate-300/80 truncate mt-0.5">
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
