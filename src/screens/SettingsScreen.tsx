import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  HardDrive,
  Music,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { soundService } from '../audio/soundService';
import { APP_VERSION } from '../config/appInfo';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { ModalDialog } from '../components/shared/ModalDialog';
import { PWAInstallButton } from '../components/shared/PWAInstallButton';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import type { SaveConflictInfo } from '../hooks/useGameSave';
import { useMotionPreference } from '../hooks/useEffectiveReducedMotion';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  getCosmeticLookups,
  resolveCustomizationWithUnlocks,
  THEME_DEFINITIONS,
} from '../profile/profileCustomization';
import type { ParseImportResult } from '../storage/saveExportImport';
import type { GameMode } from '../types/game';
import type { PlayerProfile, PlayerSettings } from '../types/profile';
import {
  CURRENT_SAVE_VERSION,
  type ImportSaveSummary,
  type SaveHealthStatus,
} from '../types/save';
import { formatNumber } from '../utils/format';

interface SettingsScreenProps {
  profile: PlayerProfile;
  saveHealth: SaveHealthStatus;
  saveRevision: number;
  lastSavedAtIso: string | null;
  hasValidBackup: boolean;
  conflictInfo: SaveConflictInfo | null;
  onBack: () => void;
  onOpenThemes?: () => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onReplayWelcome?: () => void;
  onReplayModeTutorial?: (mode: GameMode) => void;
  onResetOnboarding?: () => void;
  onResetProfile: () => void;
  onExportSave: () => { ok: boolean; filename: string; content: string; error?: string };
  onPreviewImportSave: (rawText: string) => ParseImportResult;
  onApplyImportedSave: (
    rawText: string,
  ) => { ok: boolean; summary?: ImportSaveSummary; error?: string };
  onResolveConflictUseExternal: () => boolean;
  onResolveConflictKeepCurrent: () => boolean;
}

function formatSavedTimestamp(iso: string | null): string {
  if (!iso) return 'Not saved to disk yet';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Saved locally';
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  profile,
  saveHealth,
  saveRevision,
  lastSavedAtIso,
  hasValidBackup,
  conflictInfo,
  onBack,
  onOpenThemes,
  onUpdateSettings,
  onReplayWelcome,
  onReplayModeTutorial,
  onResetOnboarding,
  onResetProfile,
  onExportSave,
  onPreviewImportSave,
  onApplyImportedSave,
  onResolveConflictUseExternal,
  onResolveConflictKeepCurrent,
}) => {
  const isOnline = useOnlineStatus();
  const {
    systemReducedMotion,
    allowMotionOverride,
    setAllowMotionOverride,
  } = useMotionPreference(profile.settings.reducedMotion);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [tutorialResetNote, setTutorialResetNote] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    rawText: string;
    summary: ImportSaveSummary;
  } | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const [hapticFeedbackNote, setHapticFeedbackNote] = useState<string | null>(null);
  const hapticsSupported = soundService.isHapticsSupported();
  const waterTutDone = Boolean(profile.onboarding?.waterTutorialCompleted);
  const ballTutDone = Boolean(profile.onboarding?.ballTutorialCompleted);

  const toggleRows: Array<{
    key: keyof PlayerSettings;
    label: string;
    description: string;
    icon: React.ReactNode;
    activeColorClass?: string;
    testId: string;
  }> = [
    {
      key: 'masterMuted',
      label: 'Master Mute',
      description: 'Silence all sound effects and ambient music at once.',
      icon: profile.settings.masterMuted ? (
        <VolumeX className="w-5 h-5 text-rose-300" />
      ) : (
        <Volume2 className="w-5 h-5 text-indigo-300" />
      ),
      activeColorClass: 'bg-rose-500',
      testId: 'toggle-masterMuted',
    },
    {
      key: 'soundEnabled',
      label: 'Sound Effects',
      description: profile.settings.masterMuted
        ? 'Play liquid pour and ball drop audio cues (overridden while Master Mute is active).'
        : 'Play crisp liquid pour, ball drop, booster, and victory audio cues.',
      icon: <Volume2 className="w-5 h-5 text-sky-300" />,
      testId: 'toggle-soundEnabled',
    },
    {
      key: 'musicEnabled',
      label: 'Ambient Music',
      description: profile.settings.masterMuted
        ? 'Gentle ambient soundtrack during puzzle sessions (overridden while Master Mute is active).'
        : 'Gentle procedural soundtrack during puzzle sessions.',
      icon: <Music className="w-5 h-5 text-purple-300" />,
      testId: 'toggle-musicEnabled',
    },
    {
      key: 'hapticsEnabled',
      label: 'Haptic Feedback',
      description: hapticsSupported
        ? 'Subtle tactile vibration pulses on supported mobile devices (works even when audio is muted).'
        : 'Subtle tactile vibration pulses (not supported or blocked in this browser/embed).',
      icon: <Smartphone className="w-5 h-5 text-emerald-300" />,
      testId: 'toggle-hapticsEnabled',
    },
    {
      key: 'colorblindLabels',
      label: 'Colorblind Symbols',
      description: 'Display high-contrast letter markers on liquids and balls.',
      icon: <Eye className="w-5 h-5 text-amber-300" />,
      testId: 'toggle-colorblindLabels',
    },
    {
      key: 'reducedMotion',
      label: 'Reduced Motion',
      description: systemReducedMotion
        ? allowMotionOverride && !profile.settings.reducedMotion
          ? 'Your device prefers Reduced Motion, but gameplay animations are enabled for this app.'
          : 'Animations are currently turned off by your device or browser’s Reduced Motion setting.'
        : 'Minimize non-essential transitions and motion effects.',
      icon: <RotateCcw className="w-5 h-5 text-slate-300" />,
      testId: 'toggle-reducedMotion',
    },
  ];

  const handleToggleSetting = (key: keyof PlayerSettings, currentVal: boolean) => {
    const nextVal = !currentVal;
    onUpdateSettings({ [key]: nextVal });
    if (key === 'masterMuted') {
      soundService.configure({ masterMuted: nextVal });
      if (!nextVal) soundService.play('tap');
    } else if (key === 'soundEnabled') {
      soundService.configure({ soundEnabled: nextVal });
      if (nextVal && !profile.settings.masterMuted) soundService.play('select');
    } else if (key === 'musicEnabled') {
      soundService.configure({ musicEnabled: nextVal });
      soundService.play('tap');
    } else if (key === 'hapticsEnabled') {
      soundService.configure({ hapticsEnabled: nextVal });
      soundService.play('tap');
      if (nextVal) {
        const triggered = soundService.pulseHaptic('medium');
        setHapticFeedbackNote(
          triggered
            ? null
            : 'Vibration is unavailable or blocked in this browser, embed frame, or device settings.',
        );
      } else {
        setHapticFeedbackNote(null);
      }
    } else {
      soundService.play('tap');
    }
  };

  const handleExportClick = () => {
    setSaveFeedback(null);
    const res = onExportSave();
    if (res.ok) {
      soundService.play('reward');
      setSaveFeedback({
        tone: 'success',
        message: `Local backup exported as ${res.filename}.`,
      });
    } else {
      soundService.play('invalid');
      setSaveFeedback({
        tone: 'error',
        message: res.error ?? 'Could not export local save file.',
      });
    }
  };

  const handleImportFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setSaveFeedback(null);
    try {
      const rawText = await file.text();
      const preview = onPreviewImportSave(rawText);
      if (!preview.ok) {
        soundService.play('invalid');
        setSaveFeedback({
          tone: 'error',
          message: preview.error,
        });
        return;
      }
      soundService.play('tap');
      setPendingImport({
        rawText,
        summary: preview.summary,
      });
    } catch {
      soundService.play('invalid');
      setSaveFeedback({
        tone: 'error',
        message: 'Could not read the selected file. Current save was left untouched.',
      });
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    const res = onApplyImportedSave(pendingImport.rawText);
    setPendingImport(null);
    if (res.ok && res.summary) {
      soundService.play('reward');
      setSaveFeedback({
        tone: 'success',
        message: `Restored save for ${res.summary.displayName} (${formatNumber(res.summary.coinBalance)} coins).`,
      });
    } else {
      soundService.play('invalid');
      setSaveFeedback({
        tone: 'error',
        message: res.error ?? 'Import failed; existing progress was preserved.',
      });
    }
  };

  const saveStatusMeta = (() => {
    switch (saveHealth) {
      case 'conflict':
        return {
          label: 'Tab Conflict Detected',
          colorClass: 'text-amber-300',
          icon: <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />,
        };
      case 'backup_recovered':
        return {
          label: 'Restored From Local Backup',
          colorClass: 'text-sky-300',
          icon: <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />,
        };
      case 'warning':
        return {
          label: 'Storage Warning (In-Memory Active)',
          colorClass: 'text-rose-300',
          icon: <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />,
        };
      case 'saved':
      default:
        return {
          label: hasValidBackup ? 'Saved Locally & Backed Up' : 'Saved Locally',
          colorClass: 'text-emerald-300',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />,
        };
    }
  })();

  return (
    <div className="flex-1 flex flex-col">
      <TopNavHeader
        title="Settings"
        subtitle="Audio controls, accessibility & local save"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10 animate-screen-enter">
        <GlassPanel className="p-5 sm:p-6 divide-y divide-white/10">
          {toggleRows.map((row) => {
            const enabled = profile.settings[row.key];
            const isOverriddenByMute =
              profile.settings.masterMuted &&
              (row.key === 'soundEnabled' || row.key === 'musicEnabled');

            return (
              <div
                key={row.key}
                className="py-4 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/8 border border-white/10 flex items-center justify-center shrink-0">
                    {row.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-semibold text-base text-white">
                        {row.label}
                      </span>
                      {row.key === 'soundEnabled' &&
                        enabled &&
                        !profile.settings.masterMuted && (
                          <button
                            type="button"
                            onClick={() => soundService.play('reward')}
                            className="inline-flex items-center min-h-[40px] px-2.5 -my-1.5 rounded-lg text-xs font-medium text-sky-300 hover:text-sky-200 hover:bg-white/8 underline underline-offset-4 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                          >
                            Test sound
                          </button>
                        )}
                      {row.key === 'hapticsEnabled' && enabled && (
                        <button
                          type="button"
                          data-testid="test-haptics-btn"
                          onClick={() => {
                            const triggered = soundService.pulseHaptic('medium');
                            setHapticFeedbackNote(
                              triggered
                                ? 'Test vibration triggered.'
                                : 'Vibration is unavailable or blocked in this browser, embed frame, or device settings.',
                            );
                          }}
                          className="inline-flex items-center min-h-[40px] px-2.5 -my-1.5 rounded-lg text-xs font-medium text-emerald-300 hover:text-emerald-200 hover:bg-white/8 underline underline-offset-4 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
                        >
                          Test haptic
                        </button>
                      )}
                    </div>
                    <p
                      id={`${row.key}-desc`}
                      className={`text-xs sm:text-sm mt-0.5 ${
                        isOverriddenByMute ? 'text-slate-400' : 'text-slate-300/75'
                      }`}
                    >
                      {row.description}
                    </p>
                    {row.key === 'hapticsEnabled' && hapticFeedbackNote && (
                      <p
                        role="status"
                        aria-live="polite"
                        data-testid="haptics-feedback-note"
                        className="text-xs text-emerald-200/90 mt-1"
                      >
                        {hapticFeedbackNote}
                      </p>
                    )}
                    {row.key === 'reducedMotion' &&
                      systemReducedMotion &&
                      !profile.settings.reducedMotion && (
                        <button
                          type="button"
                          data-testid="settings-motion-override-btn"
                          onClick={() => {
                            setAllowMotionOverride(!allowMotionOverride);
                            soundService.play('tap');
                          }}
                          className="mt-1 inline-flex items-center min-h-[36px] px-2.5 -ml-2.5 rounded-lg text-xs font-semibold text-amber-200 hover:text-white hover:bg-white/8 underline underline-offset-4 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                        >
                          {allowMotionOverride
                            ? 'Follow device Reduced Motion setting'
                            : 'Play animations anyway'}
                        </button>
                      )}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={row.label}
                  aria-describedby={`${row.key}-desc`}
                  data-testid={row.testId}
                  onClick={() => handleToggleSetting(row.key, enabled)}
                  className="inline-flex items-center justify-center min-w-[56px] min-h-[44px] -my-1.5 rounded-full shrink-0 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b1a] cursor-pointer"
                >
                  <span
                    className={`relative inline-flex items-center w-14 h-8 rounded-full transition-colors duration-150 ${
                      enabled
                        ? row.activeColorClass ?? 'bg-indigo-500'
                        : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block w-6 h-6 rounded-full bg-white shadow transition-transform duration-150 ${
                        enabled ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              </div>
            );
          })}
        </GlassPanel>

        {onOpenThemes && (() => {
          const activeTheme = getCosmeticLookups(
            resolveCustomizationWithUnlocks(profile, profile.customization),
          ).theme;
          return (
            <GlassPanel
              className="p-5 sm:p-6 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4"
              data-testid="settings-appearance-panel"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl border border-white/20 shrink-0 flex items-center justify-center ${activeTheme.previewBackdropClass}`}
                  aria-hidden="true"
                >
                  <Palette className="w-5 h-5 text-white drop-shadow" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h2 className="font-display text-base font-bold text-white">
                    Appearance &amp; Theme
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300/80">
                    Active theme:{' '}
                    <span className={`font-semibold ${activeTheme.accentTextClass}`}>
                      {activeTheme.name}
                    </span>{' '}
                    · {THEME_DEFINITIONS.length} themes available
                  </p>
                </div>
              </div>
              <GameButton
                variant="secondary"
                className="text-xs sm:text-sm shrink-0 min-h-[42px] w-full sm:w-auto"
                data-testid="settings-browse-themes-btn"
                onClick={onOpenThemes}
              >
                Browse Themes
              </GameButton>
            </GlassPanel>
          );
        })()}

        <GlassPanel className="p-5 sm:p-6 space-y-4" data-testid="settings-tutorials-panel">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/8 border border-white/10 flex items-center justify-center text-sky-300 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="font-display text-base font-bold text-white">
                Tutorials &amp; How to Play
              </h2>
              <p className="text-xs sm:text-sm text-slate-300/80">
                Replay mode guides or review game controls anytime without affecting your progress or coins.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-sky-200">Water Sort Tutorial</div>
                <div className="text-[11px] text-slate-300/75">
                  {waterTutDone ? 'Completed · Ready to replay' : 'Not yet viewed'}
                </div>
              </div>
              {onReplayModeTutorial && (
                <GameButton
                  variant="secondary"
                  className="px-3 py-1.5 text-xs shrink-0 min-h-[38px]"
                  data-testid="settings-replay-water-tutorial"
                  onClick={() => onReplayModeTutorial('water')}
                >
                  Open
                </GameButton>
              )}
            </div>

            <div className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-purple-200">Ball Sort Tutorial</div>
                <div className="text-[11px] text-slate-300/75">
                  {ballTutDone ? 'Completed · Ready to replay' : 'Not yet viewed'}
                </div>
              </div>
              {onReplayModeTutorial && (
                <GameButton
                  variant="secondary"
                  className="px-3 py-1.5 text-xs shrink-0 min-h-[38px]"
                  data-testid="settings-replay-ball-tutorial"
                  onClick={() => onReplayModeTutorial('ball')}
                >
                  Open
                </GameButton>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onReplayWelcome && (
              <GameButton
                variant="secondary"
                className="text-xs sm:text-sm"
                data-testid="settings-replay-welcome"
                onClick={onReplayWelcome}
              >
                <Sparkles className="w-4 h-4 text-indigo-300" />
                <span>Welcome Guide</span>
              </GameButton>
            )}
            {onResetOnboarding && (
              <GameButton
                variant="ghost"
                className="text-xs sm:text-sm"
                data-testid="settings-reset-onboarding"
                onClick={() => {
                  onResetOnboarding();
                  setTutorialResetNote(
                    'Beginner tutorial prompts reset. Progress, coins, and XP were left unchanged.',
                  );
                }}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset Tutorial Prompts</span>
              </GameButton>
            )}
          </div>

          {tutorialResetNote && (
            <p
              role="status"
              data-testid="settings-onboarding-reset-note"
              className="text-xs text-emerald-200"
            >
              {tutorialResetNote}
            </p>
          )}
        </GlassPanel>

        <GlassPanel className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/8 border border-white/10 flex items-center justify-center text-indigo-300 shrink-0">
                <HardDrive className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2 className="font-display text-base font-bold text-white">
                  Local Save, Backup &amp; Offline
                </h2>
                <p className="text-xs sm:text-sm text-slate-300/80">
                  v{APP_VERSION} · Save Schema v{CURRENT_SAVE_VERSION} · Revision #{saveRevision} · Player ID{' '}
                  <span className="font-mono-num">{profile.playerId}</span>
                </p>
              </div>
            </div>

            <PWAInstallButton />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 space-y-1"
              data-testid="save-status-card"
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                {saveStatusMeta.icon}
                <span className={saveStatusMeta.colorClass}>{saveStatusMeta.label}</span>
              </div>
              <p className="text-xs text-slate-300/80">
                Last saved: <span className="text-slate-200">{formatSavedTimestamp(lastSavedAtIso)}</span>
              </p>
            </div>

            <div
              className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 space-y-1"
              data-testid="connectivity-status-card"
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                {isOnline ? (
                  <>
                    <Wifi className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span className="text-emerald-300">Online · Offline Cache Active</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="text-amber-300">Offline Mode · Playing Locally</span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-300/80">
                {isOnline
                  ? 'All saves and backups remain stored locally on this device.'
                  : 'Levels, puzzles, rewards, and saves continue working without internet.'}
              </p>
            </div>
          </div>

          {conflictInfo && (
            <div
              role="alert"
              data-testid="save-conflict-panel"
              className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/35 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-amber-100">
                    Multiple-Tab Save Conflict Detected
                  </h3>
                  <p className="text-xs sm:text-sm text-amber-100/85 leading-relaxed">
                    Another open tab saved Revision #{conflictInfo.externalRevision} (
                    {formatNumber(conflictInfo.externalSummary.coinBalance)} coins · Water L
                    {conflictInfo.externalSummary.waterHighestUnlocked} / Ball L
                    {conflictInfo.externalSummary.ballHighestUnlocked}). Choose which save to keep:
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <GameButton
                  variant="cyan"
                  data-testid="resolve-use-external-btn"
                  onClick={() => {
                    if (onResolveConflictUseExternal()) {
                      soundService.play('tap');
                      setSaveFeedback({
                        tone: 'success',
                        message: 'Reloaded newer save from your other browser tab.',
                      });
                    }
                  }}
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Reload Newer Save</span>
                </GameButton>
                <GameButton
                  variant="secondary"
                  data-testid="resolve-keep-current-btn"
                  onClick={() => {
                    if (onResolveConflictKeepCurrent()) {
                      soundService.play('tap');
                      setSaveFeedback({
                        tone: 'success',
                        message: 'Kept this tab’s state and updated your local save.',
                      });
                    }
                  }}
                >
                  <span>Keep This Tab’s Progress</span>
                </GameButton>
              </div>
            </div>
          )}

          {saveFeedback && (
            <div
              role={saveFeedback.tone === 'error' ? 'alert' : 'status'}
              data-testid={
                saveFeedback.tone === 'error' ? 'import-error-alert' : 'save-feedback-status'
              }
              className={`p-3.5 rounded-2xl border text-xs sm:text-sm ${
                saveFeedback.tone === 'error'
                  ? 'bg-rose-500/12 border-rose-400/35 text-rose-100'
                  : 'bg-emerald-500/12 border-emerald-400/30 text-emerald-100'
              }`}
            >
              {saveFeedback.message}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <GameButton
              variant="secondary"
              onClick={handleExportClick}
              data-testid="export-save-btn"
            >
              <Download className="w-4 h-4 text-sky-300" />
              <span>Export Save File</span>
            </GameButton>

            <GameButton
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
              data-testid="import-save-btn"
            >
              <Upload className="w-4 h-4 text-purple-300" />
              <span>Import Save File</span>
            </GameButton>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              aria-label="Import save JSON file"
              data-testid="import-save-input"
              onChange={handleImportFileSelected}
              className="sr-only"
            />
          </div>

          <div className="pt-2 border-t border-white/10">
            {!confirmReset ? (
              <GameButton
                variant="ghost"
                onClick={() => setConfirmReset(true)}
                data-testid="reset-save-trigger"
              >
                Reset Local Save Data
              </GameButton>
            ) : (
              <div
                role="alertdialog"
                aria-labelledby="reset-save-heading"
                className="p-4 rounded-2xl bg-red-500/10 border border-red-400/30 space-y-3"
              >
                <p id="reset-save-heading" className="text-sm text-red-100 leading-relaxed">
                  Resetting clears your local coins, active puzzles, local backup, unlocked levels, Daily Challenge streak, and settings on this browser. Export a backup first if you may want to restore later.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <GameButton
                    variant="secondary"
                    onClick={() => {
                      onResetProfile();
                      setConfirmReset(false);
                    }}
                    className="bg-red-600/80 hover:bg-red-600 border-red-400/40"
                    data-testid="confirm-reset-save-btn"
                  >
                    Confirm Reset
                  </GameButton>
                  <GameButton
                    variant="ghost"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </GameButton>
                </div>
              </div>
            )}
          </div>
        </GlassPanel>
      </main>

      <ModalDialog
        open={pendingImport !== null}
        title="Replace Current Save?"
        subtitle="Review imported local backup details before overwriting"
        onClose={() => setPendingImport(null)}
      >
        {pendingImport && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300/80">Player</span>
                <span className="font-semibold text-white">{pendingImport.summary.displayName}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300/80">Coins</span>
                <span className="font-mono-num font-semibold text-amber-200">
                  {formatNumber(pendingImport.summary.coinBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300/80">Water Sort</span>
                <span className="font-mono-num text-sky-200">
                  Level {pendingImport.summary.waterHighestUnlocked} ({pendingImport.summary.waterCompleted} solved)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300/80">Ball Sort</span>
                <span className="font-mono-num text-purple-200">
                  Level {pendingImport.summary.ballHighestUnlocked} ({pendingImport.summary.ballCompleted} solved)
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300/80">Total Stars</span>
                <span className="font-mono-num text-amber-200">
                  {pendingImport.summary.totalStarsEarned} ★
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-300/80 leading-relaxed">
              This will replace your active browser progress with the imported file while keeping duplicate-reward protections active.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <GameButton
                variant="secondary"
                fullWidth
                className="px-3 text-sm"
                onClick={() => setPendingImport(null)}
              >
                Cancel
              </GameButton>
              <GameButton
                variant="primary"
                fullWidth
                className="px-3 text-sm"
                onClick={handleConfirmImport}
                data-testid="confirm-import-btn"
              >
                Confirm Import
              </GameButton>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
