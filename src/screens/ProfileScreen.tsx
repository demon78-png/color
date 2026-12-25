import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  Clock,
  Flame,
  Lock,
  Palette,
  Pencil,
  RotateCcw,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { AchievementShowcase } from '../components/profile/AchievementShowcase';
import { PersonalRecordsPanel } from '../components/profile/PersonalRecordsPanel';
import {
  AvatarSvgArtwork,
  DisplayBadgeIcon,
  PlayerAvatar,
} from '../components/profile/PlayerAvatar';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { BallTubeSvg } from '../components/ball-sort/BallTubeSvg';
import { WaterBottleSvg } from '../components/water-sort/WaterBottleSvg';
import { getPlayerLevelProgress } from '../profile/playerProgressionService';
import {
  AVATAR_DEFINITIONS,
  BACKGROUND_DEFINITIONS,
  BALL_SKIN_DEFINITIONS,
  BALL_TUBE_STYLE_DEFINITIONS,
  DEFAULT_BALL_SKIN_ID,
  DEFAULT_BALL_TUBE_STYLE_ID,
  DEFAULT_GAMEPLAY_BACKGROUND_ID,
  DEFAULT_WATER_BOTTLE_STYLE_ID,
  DISPLAY_BADGE_DEFINITIONS,
  DISPLAY_NAME_MAX_LENGTH,
  FRAME_DEFINITIONS,
  GAMEPLAY_BACKGROUND_DEFINITIONS,
  getCosmeticLookups,
  getCosmeticUnlockProgress,
  getUnlockedCosmeticsSummary,
  MAX_EQUIPPED_BADGES,
  resolveCustomizationWithUnlocks,
  THEME_DEFINITIONS,
  TITLE_DEFINITIONS,
  validateDisplayName,
  WATER_BOTTLE_STYLE_DEFINITIONS,
} from '../profile/profileCustomization';
import { applyDocumentTheme } from '../profile/themeService';
import { getLevelMasterySummary } from '../profile/levelMastery';
import { computeProfileStatisticsSummary } from '../profile/profileStatistics';
import type {
  PlayerProfile,
  ProfileCustomizationState,
} from '../types/profile';
import { formatNumber, formatPlayTime } from '../utils/format';

type ProfileTab = 'overview' | 'records' | 'achievements' | 'customize';
type CustomizeCategory =
  | 'avatar'
  | 'frame'
  | 'background'
  | 'theme'
  | 'title'
  | 'badge'
  | 'water_bottle'
  | 'ball_tube'
  | 'ball_skin'
  | 'gameplay_bg';

interface ProfileScreenProps {
  profile: PlayerProfile;
  initialTab?: ProfileTab;
  initialCustomizeCategory?: CustomizeCategory;
  onBack: () => void;
  onUpdateDisplayName: (name: string) => {
    ok: boolean;
    normalized: string;
    error?: string;
  };
  onUpdateCustomization: (patch: Partial<ProfileCustomizationState>) => {
    ok: boolean;
    error?: string;
  };
  onOpenMastery?: () => void;
}

function formatCreatedDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Local Save';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  });
}

function customizationsEqual(
  a: ProfileCustomizationState,
  b: ProfileCustomizationState,
): boolean {
  return (
    a.avatarId === b.avatarId &&
    a.frameId === b.frameId &&
    a.backgroundId === b.backgroundId &&
    a.themeId === b.themeId &&
    a.titleId === b.titleId &&
    (a.waterBottleStyleId ?? DEFAULT_WATER_BOTTLE_STYLE_ID) ===
      (b.waterBottleStyleId ?? DEFAULT_WATER_BOTTLE_STYLE_ID) &&
    (a.ballTubeStyleId ?? DEFAULT_BALL_TUBE_STYLE_ID) ===
      (b.ballTubeStyleId ?? DEFAULT_BALL_TUBE_STYLE_ID) &&
    (a.ballSkinId ?? DEFAULT_BALL_SKIN_ID) ===
      (b.ballSkinId ?? DEFAULT_BALL_SKIN_ID) &&
    (a.gameplayBackgroundId ?? DEFAULT_GAMEPLAY_BACKGROUND_ID) ===
      (b.gameplayBackgroundId ?? DEFAULT_GAMEPLAY_BACKGROUND_ID) &&
    a.equippedBadgeIds.length === b.equippedBadgeIds.length &&
    a.equippedBadgeIds.every((id, idx) => id === b.equippedBadgeIds[idx])
  );
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  initialTab = 'overview',
  initialCustomizeCategory = 'avatar',
  onBack,
  onUpdateDisplayName,
  onUpdateCustomization,
  onOpenMastery,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
  const masterySummary = useMemo(() => getLevelMasterySummary(profile), [profile]);
  const [customizeCategory, setCustomizeCategory] = useState<CustomizeCategory>(
    initialCustomizeCategory,
  );

  // Nickname Editor State
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  // Customization Draft Preview State
  const equippedCustomization = useMemo(
    () => resolveCustomizationWithUnlocks(profile, profile.customization),
    [profile],
  );
  const [previewCustomization, setPreviewCustomization] =
    useState<ProfileCustomizationState>(equippedCustomization);
  const [previewStatusNote, setPreviewStatusNote] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(profile.displayName);
  }, [profile.displayName]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialCustomizeCategory) {
      setCustomizeCategory(initialCustomizeCategory);
    }
  }, [initialCustomizeCategory]);

  useEffect(() => {
    setPreviewCustomization(equippedCustomization);
  }, [equippedCustomization]);

  // Live full-app backdrop preview when exploring themes; always restores equipped theme on exit/tab change.
  const equippedTheme = useMemo(
    () => getCosmeticLookups(equippedCustomization).theme,
    [equippedCustomization],
  );
  const previewTheme = useMemo(
    () => getCosmeticLookups(previewCustomization).theme,
    [previewCustomization],
  );

  useEffect(() => {
    if (activeTab === 'customize' && customizeCategory === 'theme') {
      applyDocumentTheme(previewTheme.id, previewTheme.themeColorHex);
      return () => {
        applyDocumentTheme(equippedTheme.id, equippedTheme.themeColorHex);
      };
    }
    applyDocumentTheme(equippedTheme.id, equippedTheme.themeColorHex);
    return undefined;
  }, [
    activeTab,
    customizeCategory,
    previewTheme.id,
    previewTheme.themeColorHex,
    equippedTheme.id,
    equippedTheme.themeColorHex,
  ]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const flashSavedNotice = (message: string) => {
    setSavedNotice(message);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSavedNotice(null);
      savedTimerRef.current = null;
    }, 2400);
  };

  const levelInfo = useMemo(
    () => getPlayerLevelProgress(profile.xpProgression?.totalXp ?? 0),
    [profile.xpProgression?.totalXp],
  );

  const stats = useMemo(() => computeProfileStatisticsSummary(profile), [profile]);
  const unlockedSummary = useMemo(
    () => getUnlockedCosmeticsSummary(profile),
    [profile],
  );

  const activeIdentityLookups = useMemo(
    () =>
      getCosmeticLookups(
        activeTab === 'customize' ? previewCustomization : equippedCustomization,
      ),
    [activeTab, equippedCustomization, previewCustomization],
  );

  const hasPendingPreviewChanges =
    activeTab === 'customize' &&
    !customizationsEqual(previewCustomization, equippedCustomization);

  // Compute if the currently previewed selection contains any locked item
  const previewLockedReasons = useMemo(() => {
    const reasons: string[] = [];
    if (!unlockedSummary.unlockedAvatarIds.includes(previewCustomization.avatarId)) {
      const def = AVATAR_DEFINITIONS.find((a) => a.id === previewCustomization.avatarId);
      if (def) reasons.push(`Avatar "${def.name}": ${def.unlockLabel}`);
    }
    if (!unlockedSummary.unlockedFrameIds.includes(previewCustomization.frameId)) {
      const def = FRAME_DEFINITIONS.find((f) => f.id === previewCustomization.frameId);
      if (def) reasons.push(`Frame "${def.name}": ${def.unlockLabel}`);
    }
    if (!unlockedSummary.unlockedBackgroundIds.includes(previewCustomization.backgroundId)) {
      const def = BACKGROUND_DEFINITIONS.find(
        (b) => b.id === previewCustomization.backgroundId,
      );
      if (def) reasons.push(`Banner "${def.name}": ${def.unlockLabel}`);
    }
    if (!unlockedSummary.unlockedThemeIds.includes(previewCustomization.themeId)) {
      const def = THEME_DEFINITIONS.find((t) => t.id === previewCustomization.themeId);
      if (def) reasons.push(`Theme "${def.name}": ${def.unlockLabel}`);
    }
    if (
      previewCustomization.titleId !== null &&
      !unlockedSummary.unlockedTitleIds.includes(previewCustomization.titleId)
    ) {
      const def = TITLE_DEFINITIONS.find((t) => t.id === previewCustomization.titleId);
      if (def) reasons.push(`Title "${def.name}": ${def.unlockLabel}`);
    }
    const previewBottleId =
      previewCustomization.waterBottleStyleId ?? DEFAULT_WATER_BOTTLE_STYLE_ID;
    if (!unlockedSummary.unlockedWaterBottleStyleIds.includes(previewBottleId)) {
      const def = WATER_BOTTLE_STYLE_DEFINITIONS.find((s) => s.id === previewBottleId);
      if (def) reasons.push(`Water Bottle "${def.name}": ${def.unlockLabel}`);
    }
    const previewTubeId =
      previewCustomization.ballTubeStyleId ?? DEFAULT_BALL_TUBE_STYLE_ID;
    if (!unlockedSummary.unlockedBallTubeStyleIds.includes(previewTubeId)) {
      const def = BALL_TUBE_STYLE_DEFINITIONS.find((s) => s.id === previewTubeId);
      if (def) reasons.push(`Ball Tube "${def.name}": ${def.unlockLabel}`);
    }
    const previewSkinId = previewCustomization.ballSkinId ?? DEFAULT_BALL_SKIN_ID;
    if (!unlockedSummary.unlockedBallSkinIds.includes(previewSkinId)) {
      const def = BALL_SKIN_DEFINITIONS.find((s) => s.id === previewSkinId);
      if (def) reasons.push(`Ball Skin "${def.name}": ${def.unlockLabel}`);
    }
    const previewBgId =
      previewCustomization.gameplayBackgroundId ?? DEFAULT_GAMEPLAY_BACKGROUND_ID;
    if (!unlockedSummary.unlockedGameplayBackgroundIds.includes(previewBgId)) {
      const def = GAMEPLAY_BACKGROUND_DEFINITIONS.find((s) => s.id === previewBgId);
      if (def) reasons.push(`Board Backdrop "${def.name}": ${def.unlockLabel}`);
    }
    return reasons;
  }, [previewCustomization, unlockedSummary]);

  const handleSaveName = (event: React.FormEvent) => {
    event.preventDefault();
    const validation = validateDisplayName(nameInput);
    if (!validation.valid) {
      setNameError(validation.error ?? 'Invalid nickname.');
      return;
    }

    const res = onUpdateDisplayName(nameInput);
    if (!res.ok) {
      setNameError(res.error ?? 'Could not save nickname.');
      return;
    }

    setNameError(null);
    setEditingName(false);
    soundService.play('reward');
    flashSavedNotice('Nickname saved');
  };

  const handleEquipPreview = () => {
    if (previewLockedReasons.length > 0) {
      setPreviewStatusNote(previewLockedReasons[0]);
      return;
    }
    const res = onUpdateCustomization(previewCustomization);
    if (!res.ok) {
      setPreviewStatusNote(res.error ?? 'Unable to equip selected cosmetics.');
      return;
    }
    setPreviewStatusNote(null);
    soundService.play('reward');
    flashSavedNotice('Profile style equipped');
  };

  const handleRevertPreview = () => {
    setPreviewCustomization(equippedCustomization);
    setPreviewStatusNote(null);
    soundService.play('tap');
  };

  const toggleBadgeInPreview = (badgeId: string, unlocked: boolean) => {
    if (!unlocked) {
      const badge = DISPLAY_BADGE_DEFINITIONS.find((b) => b.id === badgeId);
      setPreviewStatusNote(badge ? `Locked: ${badge.unlockLabel}` : 'Locked badge.');
      return;
    }
    setPreviewStatusNote(null);
    setPreviewCustomization((prev) => {
      const exists = prev.equippedBadgeIds.includes(badgeId);
      if (exists) {
        return {
          ...prev,
          equippedBadgeIds: prev.equippedBadgeIds.filter((id) => id !== badgeId),
        };
      }
      if (prev.equippedBadgeIds.length >= MAX_EQUIPPED_BADGES) {
        // Replace oldest slot smoothly so user doesn't feel stuck
        return {
          ...prev,
          equippedBadgeIds: [...prev.equippedBadgeIds.slice(1), badgeId],
        };
      }
      return {
        ...prev,
        equippedBadgeIds: [...prev.equippedBadgeIds, badgeId],
      };
    });
    soundService.play('tap');
  };

  return (
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Player Profile"
        subtitle="Local profile · Offline-ready"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-12 animate-screen-enter">
        {/* Identity Hero Card */}
        <section
          aria-label="Player identity card"
          data-testid="profile-identity-card"
          className={`rounded-3xl border ${activeIdentityLookups.theme.panelRingClass} ${activeIdentityLookups.background.bannerClass} p-5 sm:p-6 shadow-[0_20px_48px_-14px_rgba(3,5,18,0.75)] space-y-5 transition-all duration-200`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <PlayerAvatar
                avatarId={activeIdentityLookups.avatar.id}
                frameId={activeIdentityLookups.frame.id}
                level={levelInfo.level}
                size="lg"
              />

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    data-testid="profile-display-name"
                    className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight truncate"
                  >
                    {profile.displayName}
                  </h2>

                  {!editingName && (
                    <button
                      type="button"
                      data-testid="profile-edit-name-btn"
                      onClick={() => {
                        setNameInput(profile.displayName);
                        setNameError(null);
                        setEditingName(true);
                        soundService.play('tap');
                      }}
                      aria-expanded={editingName}
                      aria-label="Edit nickname"
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-medium text-slate-200 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                {activeIdentityLookups.title && (
                  <div
                    data-testid="profile-equipped-title"
                    className={`text-sm font-semibold ${activeIdentityLookups.title.toneClass}`}
                  >
                    {activeIdentityLookups.title.name}
                  </div>
                )}

                <div className="font-mono-num text-xs text-slate-300/80 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>ID: {profile.playerId}</span>
                  <span aria-hidden="true">·</span>
                  <span>Joined {formatCreatedDate(profile.createdAtIso)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {unlockedSummary.unlockedCount}/{unlockedSummary.totalCount} Cosmetics
                  </span>
                </div>

                {/* Display Badges Strip */}
                {activeIdentityLookups.badges.length > 0 && (
                  <div
                    data-testid="profile-equipped-badges"
                    className="flex flex-wrap items-center gap-2 pt-1"
                  >
                    {activeIdentityLookups.badges.map((badge) => (
                      <span
                        key={badge.id}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${badge.tintClass}`}
                      >
                        <DisplayBadgeIcon iconKey={badge.iconKey} className="w-3.5 h-3.5" />
                        <span>{badge.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {savedNotice && (
              <div
                role="status"
                data-testid="profile-saved-notice"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-xs font-semibold text-emerald-200 self-start shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savedNotice}</span>
              </div>
            )}
          </div>

          {/* Inline Nickname Editor */}
          {editingName && (
            <form
              onSubmit={handleSaveName}
              noValidate
              className="rounded-2xl bg-slate-950/60 border border-white/12 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="player-display-name"
                  className="text-xs font-semibold text-slate-200"
                >
                  Player Nickname ({nameInput.trim().length}/{DISPLAY_NAME_MAX_LENGTH})
                </label>
                <span className="text-[11px] text-slate-400">
                  2–{DISPLAY_NAME_MAX_LENGTH} characters
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="player-display-name"
                  data-testid="profile-name-input"
                  type="text"
                  maxLength={DISPLAY_NAME_MAX_LENGTH + 8}
                  value={nameInput}
                  aria-invalid={nameError !== null}
                  aria-describedby={nameError ? 'profile-name-error' : undefined}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-white/8 border border-white/15 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  placeholder="Enter player nickname"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <GameButton
                    type="submit"
                    variant="primary"
                    data-testid="profile-save-name-btn"
                  >
                    <Check className="w-4 h-4" />
                    <span>Save</span>
                  </GameButton>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingName(false);
                      setNameInput(profile.displayName);
                      setNameError(null);
                    }}
                    aria-label="Cancel nickname edit"
                    className="min-h-[44px] px-3.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>

              {nameError && (
                <p
                  id="profile-name-error"
                  role="alert"
                  data-testid="profile-name-error"
                  className="text-xs font-medium text-rose-300"
                >
                  {nameError}
                </p>
              )}
            </form>
          )}

          {/* Player Level & XP Bar */}
          <div className="rounded-2xl bg-slate-950/45 border border-white/10 p-4 space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <span
                  data-testid="profile-player-level"
                  className="font-display text-lg sm:text-xl font-bold text-white"
                >
                  Level {levelInfo.level}
                </span>
                <span className={`font-mono-num text-xs font-semibold ${activeIdentityLookups.theme.accentTextClass}`}>
                  {formatNumber(levelInfo.totalXp)} Total XP
                </span>
              </div>

              <div
                data-testid="profile-xp-numbers"
                className="font-mono-num text-xs text-slate-300"
              >
                {levelInfo.isMaxLevel
                  ? 'Max Level Reached'
                  : `${formatNumber(levelInfo.xpIntoCurrentLevel)} / ${formatNumber(levelInfo.xpRequiredForNextLevel)} XP · ${levelInfo.progressPercent}%`}
              </div>
            </div>

            <div
              role="progressbar"
              aria-label="Level XP progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={levelInfo.progressPercent}
              className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden"
            >
              <div
                className={`h-full rounded-full ${activeIdentityLookups.theme.xpBarClass} transition-[width] duration-300`}
                style={{ width: `${Math.max(levelInfo.totalXp > 0 ? 4 : 0, levelInfo.progressPercent)}%` }}
              />
            </div>

            <p className="text-xs text-slate-300/75">
              Earn XP by clearing Water Sort &amp; Ball Sort levels, achieving 2★/3★ ratings, completing Daily Challenges, and unlocking achievements.
            </p>
          </div>
        </section>

        {/* Live Customize Preview Action Bar */}
        {activeTab === 'customize' && (hasPendingPreviewChanges || previewStatusNote) && (
          <GlassPanel
            data-testid="profile-customize-preview-bar"
            className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-indigo-400/35"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                <span>
                  {previewLockedReasons.length > 0
                    ? 'Previewing Locked Item'
                    : 'Previewing Custom Style'}
                </span>
              </div>
              <p className="text-xs text-slate-300/85 mt-0.5 truncate">
                {previewStatusNote ??
                  previewLockedReasons[0] ??
                  'Preview updates the card above. Equip when ready.'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="profile-revert-preview-btn"
                onClick={handleRevertPreview}
                className="min-h-[40px] px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Revert</span>
              </button>
              <GameButton
                variant="primary"
                data-testid="profile-apply-customization-btn"
                disabled={previewLockedReasons.length > 0 || !hasPendingPreviewChanges}
                onClick={handleEquipPreview}
                className="px-4 py-2 text-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Equip Style</span>
              </GameButton>
            </div>
          </GlassPanel>
        )}

        {/* Profile Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Profile sections"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 p-1.5 rounded-2xl glass-panel-subtle"
        >
          {(
            [
              {
                id: 'overview',
                mobileLabel: 'Overview',
                desktopLabel: 'Overview & Stats',
                icon: <BarChart3 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
              },
              {
                id: 'records',
                mobileLabel: 'Records',
                desktopLabel: 'Records',
                icon: <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
              },
              {
                id: 'achievements',
                mobileLabel: 'Achievements',
                desktopLabel: 'Achievements',
                icon: <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
              },
              {
                id: 'customize',
                mobileLabel: 'Customize',
                desktopLabel: 'Customize',
                icon: <Palette className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />,
              },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                data-testid={`profile-tab-${tab.id}`}
                onClick={() => {
                  soundService.play('tap');
                  setActiveTab(tab.id);
                }}
                className={`min-h-[44px] px-2 sm:px-3 py-2 rounded-xl text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                  selected
                    ? 'bg-indigo-500/35 border border-indigo-300/40 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white border border-transparent'
                }`}
              >
                {tab.icon}
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.desktopLabel}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: OVERVIEW & STATISTICS DASHBOARD */}
        {activeTab === 'overview' && (
          <div className="space-y-5" data-testid="profile-overview-panel">
            {/* Primary KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <GlassPanel subtle className="p-4 space-y-1">
                <div className="text-xs text-slate-300/75">Levels Cleared</div>
                <div
                  data-testid="stat-total-levels"
                  className="font-mono-num text-2xl font-bold text-white"
                >
                  {formatNumber(stats.totalLevelsCompleted)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-300/70">
                  {stats.totalLevelsCompleted > 0 && stats.overallCompletionPercent === 0
                    ? '<1%'
                    : `${stats.overallCompletionPercent}%`}{' '}
                  of {formatNumber(stats.totalLevelsAvailable)}
                </div>
              </GlassPanel>

              <GlassPanel subtle className="p-4 space-y-1">
                <div className="text-xs text-slate-300/75">Stars Earned</div>
                <div
                  data-testid="stat-total-stars"
                  className="font-mono-num text-2xl font-bold text-amber-200 flex items-center gap-1.5"
                >
                  <span>{formatNumber(stats.totalStarsEarned)}</span>
                  <Star className="w-4 h-4 fill-amber-300 text-amber-300" />
                </div>
                <div
                  data-testid="stat-total-perfect"
                  className="font-mono-num text-[11px] text-slate-300/70 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
                >
                  <span className="whitespace-nowrap">
                    {formatNumber(stats.totalThreeStarClears)} 3★
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap text-amber-200/90">
                    {formatNumber(stats.totalPerfectClears)} perfect
                  </span>
                </div>
              </GlassPanel>

              <GlassPanel subtle className="p-4 space-y-1">
                <div className="text-xs text-slate-300/75">Total Moves</div>
                <div
                  data-testid="stat-total-moves"
                  className="font-mono-num text-2xl font-bold text-white"
                >
                  {formatNumber(stats.totalMovesMade)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-300/70">
                  {stats.averageMovesPerCompletedLevel !== null
                    ? `${stats.averageMovesPerCompletedLevel} avg / clear`
                    : 'Clear a level to track avg'}
                </div>
              </GlassPanel>

              <GlassPanel subtle className="p-4 space-y-1">
                <div className="text-xs text-slate-300/75 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-sky-300" />
                  <span>Play Time</span>
                </div>
                <div
                  data-testid="stat-play-time"
                  className="font-mono-num text-2xl font-bold text-white"
                >
                  {formatPlayTime(stats.totalPlayTimeSeconds)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-300/70">
                  Active puzzle sessions
                </div>
              </GlassPanel>
            </div>

            {/* Mode Progression Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <GlassPanel className="p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white">
                    Water Sort Mastery
                  </h3>
                  <span className="font-mono-num text-xs font-semibold text-sky-300">
                    {stats.waterLevelsCompleted > 0 && stats.waterCompletionPercent === 0
                      ? '<1%'
                      : `${stats.waterCompletionPercent}%`}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-[width] duration-300"
                    style={{
                      width: `${Math.max(
                        stats.waterLevelsCompleted > 0 ? 2 : 0,
                        stats.waterCompletionPercent,
                      )}%`,
                    }}
                  />
                </div>

                <dl className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs sm:text-sm pt-1">
                  <div>
                    <dt className="text-slate-400 text-xs">Cleared</dt>
                    <dd className="font-mono-num font-semibold text-white">
                      {stats.waterLevelsCompleted} / {stats.waterTotalLevels}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 text-xs">Unlocked Level</dt>
                    <dd className="font-mono-num font-semibold text-white">
                      Lvl {profile.progression.water.highestUnlockedLevel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 text-xs">Stars Earned</dt>
                    <dd className="font-mono-num font-semibold text-amber-200">
                      {formatNumber(stats.waterStarsEarned)} ★
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 text-xs">3★ Clears</dt>
                    <dd className="font-mono-num font-semibold text-emerald-300">
                      {formatNumber(stats.waterThreeStarClears)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-400 text-xs">Perfect Badges</dt>
                    <dd
                      data-testid="stat-water-perfect"
                      className="font-mono-num font-semibold text-amber-200"
                    >
                      {formatNumber(stats.waterPerfectClears)}
                    </dd>
                  </div>
                </dl>
              </GlassPanel>

              <GlassPanel className="p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-white">
                    Ball Sort Mastery
                  </h3>
                  <span className="font-mono-num text-xs font-semibold text-purple-300">
                    {stats.ballLevelsCompleted > 0 && stats.ballCompletionPercent === 0
                      ? '<1%'
                      : `${stats.ballCompletionPercent}%`}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-400 to-fuchsia-400 transition-[width] duration-300"
                    style={{
                      width: `${Math.max(
                        stats.ballLevelsCompleted > 0 ? 2 : 0,
                        stats.ballCompletionPercent,
                      )}%`,
                    }}
                  />
                </div>

                <dl className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs sm:text-sm pt-1">
                  <div>
                    <dt className="text-slate-400 text-xs">Cleared</dt>
                    <dd className="font-mono-num font-semibold text-white">
                      {stats.ballLevelsCompleted} / {stats.ballTotalLevels}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 text-xs">Unlocked Level</dt>
                    <dd className="font-mono-num font-semibold text-white">
                      Lvl {profile.progression.ball.highestUnlockedLevel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 text-xs">Stars Earned</dt>
                    <dd className="font-mono-num font-semibold text-amber-200">
                      {formatNumber(stats.ballStarsEarned)} ★
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400 text-xs">3★ Clears</dt>
                    <dd className="font-mono-num font-semibold text-emerald-300">
                      {formatNumber(stats.ballThreeStarClears)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-400 text-xs">Perfect Badges</dt>
                    <dd
                      data-testid="stat-ball-perfect"
                      className="font-mono-num font-semibold text-amber-200"
                    >
                      {formatNumber(stats.ballPerfectClears)}
                    </dd>
                  </div>
                </dl>
              </GlassPanel>
            </div>

            {/* Level Mastery Summary Card */}
            <GlassPanel
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              data-testid="profile-mastery-summary"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-lg font-bold text-white">
                    Level Mastery
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm font-mono-num">
                  <span className="text-amber-300">
                    Bronze {masterySummary.totalBronze}
                  </span>
                  <span className="text-slate-200">
                    Silver {masterySummary.totalSilver}
                  </span>
                  <span className="text-yellow-300">
                    Gold {masterySummary.totalGold}
                  </span>
                  <span className="text-slate-400">
                    ({masterySummary.totalTiersEarned} / {masterySummary.totalTiersPossible} tiers)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 font-mono-num">
                  Water: {masterySummary.water.totalTiersEarned} · Ball: {masterySummary.ball.totalTiersEarned} · +{formatNumber(masterySummary.totalCoinsEarned)} coins · +{formatNumber(masterySummary.totalXpEarned)} XP
                </p>
              </div>
              {onOpenMastery && (
                <GameButton
                  variant="secondary"
                  size="sm"
                  data-testid="profile-open-mastery-btn"
                  onClick={() => {
                    soundService.play('tap');
                    onOpenMastery();
                  }}
                >
                  <Award className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>View Mastery</span>
                </GameButton>
              )}
            </GlassPanel>

            {/* Daily Challenges & Milestone Consistency */}
            <GlassPanel className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-300" />
                  <span>Daily Consistency &amp; Milestones</span>
                </h3>
                <span className="font-mono-num text-xs text-slate-300/75">
                  Verified local save statistics
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-400">Daily Challenges</div>
                  <div
                    data-testid="stat-daily-completed"
                    className="font-mono-num text-xl font-bold text-white"
                  >
                    {stats.dailyChallengesCompleted}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-400">Current Streak</div>
                  <div
                    data-testid="stat-daily-streak"
                    className="font-mono-num text-xl font-bold text-emerald-300"
                  >
                    {stats.currentDailyStreak}d
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-400">Best Streak</div>
                  <div
                    data-testid="stat-daily-best-streak"
                    className="font-mono-num text-xl font-bold text-amber-200"
                  >
                    {stats.bestDailyStreak}d
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-400">Achievements</div>
                  <div
                    data-testid="stat-achievement-percent"
                    className="font-mono-num text-xl font-bold text-indigo-200"
                  >
                    {stats.achievementsUnlocked}/{stats.achievementsTotal} ({stats.achievementCompletionPercent}%)
                  </div>
                </div>
              </div>
            </GlassPanel>
          </div>
        )}

        {/* TAB 2: PERSONAL BEST RECORDS */}
        {activeTab === 'records' && (
          <div data-testid="profile-records-panel">
            <PersonalRecordsPanel profile={profile} />
          </div>
        )}

        {/* TAB 3: ACHIEVEMENT SHOWCASE */}
        {activeTab === 'achievements' && (
          <div data-testid="profile-achievements-panel">
            <AchievementShowcase profile={profile} compactHeader />
          </div>
        )}

        {/* TAB 3: PROFILE CUSTOMIZATION GALLERY */}
        {activeTab === 'customize' && (
          <div className="space-y-4" data-testid="profile-customize-panel">
            {/* Category Picker */}
            <div
              role="group"
              aria-label="Cosmetic category selector"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: 'avatar', label: 'Avatars' },
                  { id: 'frame', label: 'Frames' },
                  { id: 'background', label: 'Banners' },
                  { id: 'theme', label: 'Accent Themes' },
                  { id: 'title', label: 'Titles' },
                  { id: 'badge', label: 'Display Badges' },
                  { id: 'water_bottle', label: 'Water Bottles' },
                  { id: 'ball_tube', label: 'Ball Tubes' },
                  { id: 'ball_skin', label: 'Ball Skins' },
                  { id: 'gameplay_bg', label: 'Board Backdrops' },
                ] as const
              ).map((cat) => {
                const active = customizeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    data-testid={`customize-cat-${cat.id}`}
                    onClick={() => {
                      soundService.play('tap');
                      setCustomizeCategory(cat.id);
                    }}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      active
                        ? 'bg-indigo-500/30 border border-indigo-300/45 text-white'
                        : 'bg-white/6 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Avatars */}
            {customizeCategory === 'avatar' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {AVATAR_DEFINITIONS.map((avatar) => {
                  const unlocked = unlockedSummary.unlockedAvatarIds.includes(avatar.id);
                  const selected = previewCustomization.avatarId === avatar.id;
                  const equipped = equippedCustomization.avatarId === avatar.id;
                  return (
                    <button
                      key={avatar.id}
                      type="button"
                      data-testid={`cosmetic-avatar-${avatar.id}`}
                      onClick={() => {
                        soundService.play('tap');
                        setPreviewCustomization((prev) => ({
                          ...prev,
                          avatarId: avatar.id,
                        }));
                        setPreviewStatusNote(
                          unlocked ? null : `Locked · ${avatar.unlockLabel}`,
                        );
                      }}
                      className={`text-left rounded-2xl p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? 'bg-indigo-500/20 border-indigo-300/50'
                          : 'bg-white/5 border-white/10 hover:bg-white/8'
                      } ${!unlocked ? 'opacity-75' : ''}`}
                    >
                      <div className="w-13 h-13 rounded-2xl bg-slate-950/80 border border-white/12 flex items-center justify-center shrink-0">
                        <AvatarSvgArtwork avatarId={avatar.id} className="w-9 h-9" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-white truncate">
                            {avatar.name}
                          </span>
                          <span className="text-[11px] font-semibold shrink-0 text-slate-300">
                            {!unlocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            ) : equipped ? (
                              <span className="text-emerald-300">Equipped</span>
                            ) : selected ? (
                              <span className="text-indigo-200">Preview</span>
                            ) : (
                              'Unlocked'
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300/80 mt-0.5">
                          {unlocked ? avatar.description : avatar.unlockLabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Frames */}
            {customizeCategory === 'frame' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {FRAME_DEFINITIONS.map((frame) => {
                  const unlocked = unlockedSummary.unlockedFrameIds.includes(frame.id);
                  const selected = previewCustomization.frameId === frame.id;
                  const equipped = equippedCustomization.frameId === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      data-testid={`cosmetic-frame-${frame.id}`}
                      onClick={() => {
                        soundService.play('tap');
                        setPreviewCustomization((prev) => ({
                          ...prev,
                          frameId: frame.id,
                        }));
                        setPreviewStatusNote(
                          unlocked ? null : `Locked · ${frame.unlockLabel}`,
                        );
                      }}
                      className={`text-left rounded-2xl p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? 'bg-indigo-500/20 border-indigo-300/50'
                          : 'bg-white/5 border-white/10 hover:bg-white/8'
                      } ${!unlocked ? 'opacity-75' : ''}`}
                    >
                      <PlayerAvatar
                        avatarId={previewCustomization.avatarId}
                        frameId={frame.id}
                        size="sm"
                        showLevelTag={false}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-sm text-white truncate">
                            {frame.name}
                          </span>
                          <span className="text-[11px] font-semibold shrink-0 text-slate-300">
                            {!unlocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            ) : equipped ? (
                              <span className="text-emerald-300">Equipped</span>
                            ) : selected ? (
                              <span className="text-indigo-200">Preview</span>
                            ) : (
                              'Unlocked'
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300/80 mt-0.5">
                          {unlocked ? frame.description : frame.unlockLabel}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Profile Banners / Backgrounds */}
            {customizeCategory === 'background' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {BACKGROUND_DEFINITIONS.map((bg) => {
                  const unlocked = unlockedSummary.unlockedBackgroundIds.includes(bg.id);
                  const selected = previewCustomization.backgroundId === bg.id;
                  const equipped = equippedCustomization.backgroundId === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      data-testid={`cosmetic-background-${bg.id}`}
                      onClick={() => {
                        soundService.play('tap');
                        setPreviewCustomization((prev) => ({
                          ...prev,
                          backgroundId: bg.id,
                        }));
                        setPreviewStatusNote(
                          unlocked ? null : `Locked · ${bg.unlockLabel}`,
                        );
                      }}
                      className={`text-left rounded-2xl p-4 border space-y-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? 'bg-indigo-500/20 border-indigo-300/50'
                          : 'bg-white/5 border-white/10 hover:bg-white/8'
                      } ${!unlocked ? 'opacity-75' : ''}`}
                    >
                      <div className={`h-11 rounded-xl border border-white/15 ${bg.bannerClass}`} />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm text-white truncate">
                          {bg.name}
                        </span>
                        <span className="text-[11px] font-semibold shrink-0 text-slate-300">
                          {!unlocked ? (
                            <Lock className="w-3.5 h-3.5 text-slate-400" />
                          ) : equipped ? (
                            <span className="text-emerald-300">Equipped</span>
                          ) : selected ? (
                            <span className="text-indigo-200">Preview</span>
                          ) : (
                            'Unlocked'
                          )}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300/80">
                        {unlocked ? bg.description : bg.unlockLabel}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Accent Themes */}
            {customizeCategory === 'theme' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-xs text-slate-300/80">
                    Tap any theme to preview it live across the entire game. Puzzle colors stay vivid on every backdrop.
                  </span>
                  <span className="text-[11px] font-semibold text-slate-300/90 shrink-0 tabular-nums">
                    {unlockedSummary.unlockedThemeIds.length} / {THEME_DEFINITIONS.length} unlocked
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {THEME_DEFINITIONS.map((theme) => {
                    const unlocked = unlockedSummary.unlockedThemeIds.includes(theme.id);
                    const selected = previewCustomization.themeId === theme.id;
                    const equipped = equippedCustomization.themeId === theme.id;
                    const progress = getCosmeticUnlockProgress(theme.unlockRule, profile);
                    const progressPercent = Math.round(
                      (progress.current / progress.target) * 100,
                    );

                    return (
                      <button
                        key={theme.id}
                        type="button"
                        data-testid={`cosmetic-theme-${theme.id}`}
                        aria-pressed={selected}
                        onClick={() => {
                          soundService.play('tap');
                          setPreviewCustomization((prev) => ({
                            ...prev,
                            themeId: theme.id,
                          }));
                          setPreviewStatusNote(
                            unlocked
                              ? null
                              : `Locked · ${theme.unlockLabel} (${progress.current}/${progress.target})`,
                          );
                        }}
                        className={`text-left rounded-2xl p-3.5 border space-y-2.5 transition-colors cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                          selected
                            ? 'bg-white/10 border-white/40 ring-1 ring-white/20'
                            : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.07]'
                        }`}
                      >
                        {/* Mini-scene theme preview */}
                        <div
                          className={`relative h-16 rounded-xl border border-white/15 overflow-hidden p-2.5 flex flex-col justify-between ${theme.previewBackdropClass}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              aria-hidden="true"
                              className="w-3.5 h-3.5 rounded-full border border-white/45 shadow-sm shrink-0"
                              style={{ backgroundColor: theme.swatchHex }}
                            />
                            <div className="flex items-center gap-1" aria-hidden="true">
                              <span className="w-2 h-2 rounded-full bg-rose-400/90" />
                              <span className="w-2 h-2 rounded-full bg-sky-400/90" />
                              <span className="w-2 h-2 rounded-full bg-amber-300/90" />
                            </div>
                          </div>
                          <div className="space-y-1.5" aria-hidden="true">
                            <div className="h-2.5 w-2/3 rounded-md bg-white/12 border border-white/10" />
                            <div className="h-1.5 w-full rounded-full bg-white/12 overflow-hidden">
                              <div className={`h-full w-3/4 rounded-full ${theme.xpBarClass}`} />
                            </div>
                          </div>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-white truncate">
                              {theme.name}
                            </span>
                            <span className="text-[11px] font-semibold shrink-0 text-slate-300">
                              {!unlocked ? (
                                <span className="inline-flex items-center gap-1 text-slate-300/85">
                                  <Lock className="w-3 h-3 text-slate-400" />
                                  <span>{selected ? 'Preview' : 'Locked'}</span>
                                </span>
                              ) : equipped ? (
                                <span className="text-emerald-300">Equipped</span>
                              ) : selected ? (
                                <span className="text-indigo-200">Preview</span>
                              ) : (
                                'Unlocked'
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300/80 leading-snug">
                            {unlocked ? theme.description : theme.unlockLabel}
                          </p>
                          {!unlocked && (
                            <div className="pt-1 flex items-center gap-2">
                              <div
                                className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden"
                                aria-hidden="true"
                              >
                                <div
                                  className="h-full rounded-full bg-white/45 transition-all duration-200"
                                  style={{ width: `${progressPercent}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-semibold text-slate-300/80 tabular-nums shrink-0">
                                {progress.current}/{progress.target}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Player Titles */}
            {customizeCategory === 'title' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs text-slate-300/80">
                    Choose an unlocked title to display under your nickname, or unequip it.
                  </span>
                  {previewCustomization.titleId !== null && (
                    <button
                      type="button"
                      data-testid="cosmetic-title-unequip"
                      onClick={() => {
                        soundService.play('tap');
                        setPreviewCustomization((prev) => ({
                          ...prev,
                          titleId: null,
                        }));
                        setPreviewStatusNote(null);
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Unequip Title</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {TITLE_DEFINITIONS.map((title) => {
                    const unlocked = unlockedSummary.unlockedTitleIds.includes(title.id);
                    const selected = previewCustomization.titleId === title.id;
                    const equipped = equippedCustomization.titleId === title.id;
                    return (
                      <button
                        key={title.id}
                        type="button"
                        data-testid={`cosmetic-title-${title.id}`}
                        onClick={() => {
                          soundService.play('tap');
                          setPreviewCustomization((prev) => ({
                            ...prev,
                            titleId: prev.titleId === title.id ? null : title.id,
                          }));
                          setPreviewStatusNote(
                            unlocked ? null : `Locked · ${title.unlockLabel}`,
                          );
                        }}
                        className={`text-left rounded-2xl p-4 border space-y-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                          selected
                            ? 'bg-indigo-500/20 border-indigo-300/50'
                            : 'bg-white/5 border-white/10 hover:bg-white/8'
                        } ${!unlocked ? 'opacity-75' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-display font-bold text-sm ${title.toneClass}`}>
                            {title.name}
                          </span>
                          <span className="text-[11px] font-semibold shrink-0 text-slate-300">
                            {!unlocked ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            ) : equipped ? (
                              <span className="text-emerald-300">Equipped</span>
                            ) : selected ? (
                              <span className="text-indigo-200">Preview</span>
                            ) : (
                              'Unlocked'
                            )}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300/80">
                          {unlocked ? title.description : title.unlockLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Display Badges */}
            {customizeCategory === 'badge' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-xs text-slate-300/80">
                    Equip up to {MAX_EQUIPPED_BADGES} showcase badges ({previewCustomization.equippedBadgeIds.length}/{MAX_EQUIPPED_BADGES} selected).
                  </span>
                  {previewCustomization.equippedBadgeIds.length > 0 && (
                    <button
                      type="button"
                      data-testid="cosmetic-badges-clear"
                      onClick={() => {
                        soundService.play('tap');
                        setPreviewCustomization((prev) => ({
                          ...prev,
                          equippedBadgeIds: [],
                        }));
                        setPreviewStatusNote(null);
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-white/8 hover:bg-white/14 border border-white/12 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Clear All</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DISPLAY_BADGE_DEFINITIONS.map((badge) => {
                    const unlocked = unlockedSummary.unlockedBadgeIds.includes(badge.id);
                    const selected = previewCustomization.equippedBadgeIds.includes(
                      badge.id,
                    );
                    const equipped = equippedCustomization.equippedBadgeIds.includes(
                      badge.id,
                    );
                    return (
                      <button
                        key={badge.id}
                        type="button"
                        data-testid={`cosmetic-badge-${badge.id}`}
                        onClick={() => toggleBadgeInPreview(badge.id, unlocked)}
                        className={`text-left rounded-2xl p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                          selected
                            ? 'bg-indigo-500/20 border-indigo-300/50'
                            : 'bg-white/5 border-white/10 hover:bg-white/8'
                        } ${!unlocked ? 'opacity-75' : ''}`}
                      >
                        <div
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                            unlocked ? badge.tintClass : 'bg-white/6 border-white/10 text-slate-400'
                          }`}
                        >
                          {unlocked ? (
                            <DisplayBadgeIcon iconKey={badge.iconKey} className="w-4 h-4" />
                          ) : (
                            <Award className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-white truncate">
                              {badge.name}
                            </span>
                            <span className="text-[11px] font-semibold shrink-0 text-slate-300">
                              {!unlocked ? (
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                              ) : selected && equipped ? (
                                <span className="text-emerald-300">Equipped</span>
                              ) : selected ? (
                                <span className="text-indigo-200">Selected</span>
                              ) : equipped ? (
                                <span className="text-rose-200">Unequip</span>
                              ) : (
                                'Unlocked'
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300/80 mt-0.5">
                            {unlocked ? badge.description : badge.unlockLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Water Bottle Styles */}
            {customizeCategory === 'water_bottle' && (
              <div className="space-y-3" data-testid="cosmetic-section-water-bottle">
                <p className="text-xs text-slate-300/80 px-1">
                  Style the glass vessels across Water Sort levels, Daily Challenges, and Endless Mode. Liquid colors and symbols stay crisp.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {WATER_BOTTLE_STYLE_DEFINITIONS.map((style) => {
                    const unlocked = unlockedSummary.unlockedWaterBottleStyleIds.includes(
                      style.id,
                    );
                    const progress = getCosmeticUnlockProgress(style.unlockRule, profile);
                    const pct = Math.round((progress.current / progress.target) * 100);
                    const selected =
                      (previewCustomization.waterBottleStyleId ??
                        DEFAULT_WATER_BOTTLE_STYLE_ID) === style.id;
                    const equipped =
                      (equippedCustomization.waterBottleStyleId ??
                        DEFAULT_WATER_BOTTLE_STYLE_ID) === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        aria-pressed={selected}
                        data-testid={`cosmetic-water-bottle-${style.id}`}
                        onClick={() => {
                          soundService.play('tap');
                          setPreviewCustomization((prev) => ({
                            ...prev,
                            waterBottleStyleId: style.id,
                          }));
                          setPreviewStatusNote(
                            unlocked ? null : `Locked · ${style.unlockLabel}`,
                          );
                        }}
                        className={`text-left rounded-2xl p-3.5 sm:p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 min-w-0 ${
                          selected
                            ? 'bg-sky-500/18 border-sky-300/55'
                            : 'bg-white/5 border-white/10 hover:bg-white/8'
                        } ${!unlocked ? 'opacity-85' : ''}`}
                      >
                        <div className="w-16 h-24 rounded-2xl bg-slate-950/80 border border-white/10 flex items-center justify-center shrink-0 pointer-events-none overflow-hidden p-1">
                          <div className="scale-[0.72] origin-center -my-4">
                            <WaterBottleSvg
                              bottleIndex={0}
                              layers={['azure', 'teal', 'violet']}
                              capacity={4}
                              compact
                              bottleStyleId={style.id}
                              showColorSymbols={profile.settings.colorblindLabels}
                              reducedMotion
                            />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-white truncate">
                              {style.name}
                            </span>
                            <span className="text-[11px] font-semibold shrink-0 whitespace-nowrap">
                              {!unlocked ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Lock className="w-3 h-3" />
                                  <span>Locked</span>
                                </span>
                              ) : equipped ? (
                                <span className="text-emerald-300">Equipped</span>
                              ) : selected ? (
                                <span className="text-sky-200">Preview</span>
                              ) : (
                                <span className="text-slate-300">Unlocked</span>
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300/80 leading-snug">
                            {unlocked ? style.description : style.unlockLabel}
                          </p>
                          {!unlocked && (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                                <span>Progress</span>
                                <span>
                                  {progress.current}/{progress.target}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${style.name} unlock progress`}
                                aria-valuemin={0}
                                aria-valuemax={progress.target}
                                aria-valuenow={progress.current}
                                className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
                              >
                                <div
                                  className="h-full rounded-full bg-sky-400/80 transition-[width] duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Ball Tube Styles */}
            {customizeCategory === 'ball_tube' && (
              <div className="space-y-3" data-testid="cosmetic-section-ball-tube">
                <p className="text-xs text-slate-300/80 px-1">
                  Customize tube glass across Ball Sort levels, Daily Challenges, and Endless Mode.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BALL_TUBE_STYLE_DEFINITIONS.map((style) => {
                    const unlocked = unlockedSummary.unlockedBallTubeStyleIds.includes(
                      style.id,
                    );
                    const progress = getCosmeticUnlockProgress(style.unlockRule, profile);
                    const pct = Math.round((progress.current / progress.target) * 100);
                    const selected =
                      (previewCustomization.ballTubeStyleId ??
                        DEFAULT_BALL_TUBE_STYLE_ID) === style.id;
                    const equipped =
                      (equippedCustomization.ballTubeStyleId ??
                        DEFAULT_BALL_TUBE_STYLE_ID) === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        aria-pressed={selected}
                        data-testid={`cosmetic-ball-tube-${style.id}`}
                        onClick={() => {
                          soundService.play('tap');
                          setPreviewCustomization((prev) => ({
                            ...prev,
                            ballTubeStyleId: style.id,
                          }));
                          setPreviewStatusNote(
                            unlocked ? null : `Locked · ${style.unlockLabel}`,
                          );
                        }}
                        className={`text-left rounded-2xl p-3.5 sm:p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 min-w-0 ${
                          selected
                            ? 'bg-purple-500/18 border-purple-300/55'
                            : 'bg-white/5 border-white/10 hover:bg-white/8'
                        } ${!unlocked ? 'opacity-85' : ''}`}
                      >
                        <div className="w-16 h-24 rounded-2xl bg-slate-950/80 border border-white/10 flex items-center justify-center shrink-0 pointer-events-none overflow-hidden p-1">
                          <div className="scale-[0.72] origin-center -my-4">
                            <BallTubeSvg
                              tubeIndex={0}
                              balls={['violet', 'magenta', 'teal']}
                              capacity={4}
                              compact
                              tubeStyleId={style.id}
                              ballSkinId={
                                previewCustomization.ballSkinId ?? DEFAULT_BALL_SKIN_ID
                              }
                              showColorSymbols={profile.settings.colorblindLabels}
                              reducedMotion
                            />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-white truncate">
                              {style.name}
                            </span>
                            <span className="text-[11px] font-semibold shrink-0 whitespace-nowrap">
                              {!unlocked ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Lock className="w-3 h-3" />
                                  <span>Locked</span>
                                </span>
                              ) : equipped ? (
                                <span className="text-emerald-300">Equipped</span>
                              ) : selected ? (
                                <span className="text-purple-200">Preview</span>
                              ) : (
                                <span className="text-slate-300">Unlocked</span>
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300/80 leading-snug">
                            {unlocked ? style.description : style.unlockLabel}
                          </p>
                          {!unlocked && (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                                <span>Progress</span>
                                <span>
                                  {progress.current}/{progress.target}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${style.name} unlock progress`}
                                aria-valuemin={0}
                                aria-valuemax={progress.target}
                                aria-valuenow={progress.current}
                                className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
                              >
                                <div
                                  className="h-full rounded-full bg-purple-400/80 transition-[width] duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Ball Skins */}
            {customizeCategory === 'ball_skin' && (
              <div className="space-y-3" data-testid="cosmetic-section-ball-skin">
                <p className="text-xs text-slate-300/80 px-1">
                  Switch surface sheen on every sphere. Decorative accents always sit beneath colorblind symbols.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {BALL_SKIN_DEFINITIONS.map((skin) => {
                    const unlocked = unlockedSummary.unlockedBallSkinIds.includes(
                      skin.id,
                    );
                    const progress = getCosmeticUnlockProgress(skin.unlockRule, profile);
                    const pct = Math.round((progress.current / progress.target) * 100);
                    const selected =
                      (previewCustomization.ballSkinId ?? DEFAULT_BALL_SKIN_ID) ===
                      skin.id;
                    const equipped =
                      (equippedCustomization.ballSkinId ?? DEFAULT_BALL_SKIN_ID) ===
                      skin.id;
                    return (
                      <button
                        key={skin.id}
                        type="button"
                        aria-pressed={selected}
                        data-testid={`cosmetic-ball-skin-${skin.id}`}
                        onClick={() => {
                          soundService.play('tap');
                          setPreviewCustomization((prev) => ({
                            ...prev,
                            ballSkinId: skin.id,
                          }));
                          setPreviewStatusNote(
                            unlocked ? null : `Locked · ${skin.unlockLabel}`,
                          );
                        }}
                        className={`text-left rounded-2xl p-3.5 sm:p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-400 min-w-0 ${
                          selected
                            ? 'bg-fuchsia-500/18 border-fuchsia-300/55'
                            : 'bg-white/5 border-white/10 hover:bg-white/8'
                        } ${!unlocked ? 'opacity-85' : ''}`}
                      >
                        <div className="w-16 h-24 rounded-2xl bg-slate-950/80 border border-white/10 flex items-center justify-center shrink-0 pointer-events-none overflow-hidden p-1">
                          <div className="scale-[0.72] origin-center -my-4">
                            <BallTubeSvg
                              tubeIndex={0}
                              balls={['crimson', 'amber', 'emerald']}
                              capacity={4}
                              compact
                              tubeStyleId={
                                previewCustomization.ballTubeStyleId ??
                                DEFAULT_BALL_TUBE_STYLE_ID
                              }
                              ballSkinId={skin.id}
                              showColorSymbols={profile.settings.colorblindLabels}
                              reducedMotion
                            />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-white truncate">
                              {skin.name}
                            </span>
                            <span className="text-[11px] font-semibold shrink-0 whitespace-nowrap">
                              {!unlocked ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Lock className="w-3 h-3" />
                                  <span>Locked</span>
                                </span>
                              ) : equipped ? (
                                <span className="text-emerald-300">Equipped</span>
                              ) : selected ? (
                                <span className="text-fuchsia-200">Preview</span>
                              ) : (
                                <span className="text-slate-300">Unlocked</span>
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300/80 leading-snug">
                            {unlocked ? skin.description : skin.unlockLabel}
                          </p>
                          {!unlocked && (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                                <span>Progress</span>
                                <span>
                                  {progress.current}/{progress.target}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${skin.name} unlock progress`}
                                aria-valuemin={0}
                                aria-valuemax={progress.target}
                                aria-valuenow={progress.current}
                                className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
                              >
                                <div
                                  className="h-full rounded-full bg-fuchsia-400/80 transition-[width] duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Gameplay Board Backdrops */}
            {customizeCategory === 'gameplay_bg' && (
              <div className="space-y-3" data-testid="cosmetic-section-gameplay-bg">
                <p className="text-xs text-slate-300/80 px-1">
                  Apply subtle high-contrast backdrops directly behind puzzle boards in every mode.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {GAMEPLAY_BACKGROUND_DEFINITIONS.map((bg) => {
                    const unlocked =
                      unlockedSummary.unlockedGameplayBackgroundIds.includes(bg.id);
                    const progress = getCosmeticUnlockProgress(bg.unlockRule, profile);
                    const pct = Math.round((progress.current / progress.target) * 100);
                    const selected =
                      (previewCustomization.gameplayBackgroundId ??
                        DEFAULT_GAMEPLAY_BACKGROUND_ID) === bg.id;
                    const equipped =
                      (equippedCustomization.gameplayBackgroundId ??
                        DEFAULT_GAMEPLAY_BACKGROUND_ID) === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        aria-pressed={selected}
                        data-testid={`cosmetic-gameplay-bg-${bg.id}`}
                        onClick={() => {
                          soundService.play('tap');
                          setPreviewCustomization((prev) => ({
                            ...prev,
                            gameplayBackgroundId: bg.id,
                          }));
                          setPreviewStatusNote(
                            unlocked ? null : `Locked · ${bg.unlockLabel}`,
                          );
                        }}
                        className={`text-left rounded-2xl p-3.5 sm:p-4 border flex items-center gap-3.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 min-w-0 ${
                          selected
                            ? 'bg-indigo-500/20 border-indigo-300/50'
                            : 'bg-white/5 border-white/10 hover:bg-white/8'
                        } ${!unlocked ? 'opacity-85' : ''}`}
                      >
                        <div
                          className={`w-16 h-16 rounded-2xl border ${bg.borderAccentClass || 'border-white/12'} ${bg.previewClass} flex items-end justify-center gap-1.5 pb-2 shrink-0 overflow-hidden`}
                          aria-hidden="true"
                        >
                          <span className="w-2.5 h-8 rounded-b-md rounded-t-sm border border-white/45 bg-sky-400/50" />
                          <span className="w-2.5 h-10 rounded-b-md rounded-t-sm border border-white/45 bg-purple-400/55" />
                          <span className="w-2.5 h-6 rounded-b-md rounded-t-sm border border-white/45 bg-emerald-400/50" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-white truncate">
                              {bg.name}
                            </span>
                            <span className="text-[11px] font-semibold shrink-0 whitespace-nowrap">
                              {!unlocked ? (
                                <span className="inline-flex items-center gap-1 text-slate-400">
                                  <Lock className="w-3 h-3" />
                                  <span>Locked</span>
                                </span>
                              ) : equipped ? (
                                <span className="text-emerald-300">Equipped</span>
                              ) : selected ? (
                                <span className="text-indigo-200">Preview</span>
                              ) : (
                                <span className="text-slate-300">Unlocked</span>
                              )}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300/80 leading-snug">
                            {unlocked ? bg.description : bg.unlockLabel}
                          </p>
                          {!unlocked && (
                            <div className="space-y-1 pt-0.5">
                              <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400">
                                <span>Progress</span>
                                <span>
                                  {progress.current}/{progress.target}
                                </span>
                              </div>
                              <div
                                role="progressbar"
                                aria-label={`${bg.name} unlock progress`}
                                aria-valuemin={0}
                                aria-valuemax={progress.target}
                                aria-valuenow={progress.current}
                                className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden"
                              >
                                <div
                                  className="h-full rounded-full bg-indigo-400/80 transition-[width] duration-300"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
