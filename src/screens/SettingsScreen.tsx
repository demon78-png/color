import React, { useState } from 'react';
import { Eye, HardDrive, Music, RotateCcw, Smartphone, Volume2 } from 'lucide-react';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import type { PlayerProfile, PlayerSettings } from '../types/profile';
import { CURRENT_SAVE_VERSION } from '../types/save';

interface SettingsScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onResetProfile: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  profile,
  onBack,
  onUpdateSettings,
  onResetProfile,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const toggleRows: Array<{
    key: keyof PlayerSettings;
    label: string;
    description: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'soundEnabled',
      label: 'Sound Effects',
      description: 'Play crisp liquid pour and ball drop audio cues.',
      icon: <Volume2 className="w-5 h-5 text-sky-300" />,
    },
    {
      key: 'musicEnabled',
      label: 'Ambient Music',
      description: 'Gentle background soundtrack during puzzle sessions.',
      icon: <Music className="w-5 h-5 text-purple-300" />,
    },
    {
      key: 'hapticsEnabled',
      label: 'Haptic Feedback',
      description: 'Subtle vibration pulses on mobile devices.',
      icon: <Smartphone className="w-5 h-5 text-emerald-300" />,
    },
    {
      key: 'colorblindLabels',
      label: 'Colorblind Symbols',
      description: 'Display high-contrast letter markers on liquids and balls.',
      icon: <Eye className="w-5 h-5 text-amber-300" />,
    },
    {
      key: 'reducedMotion',
      label: 'Reduced Motion',
      description: 'Minimize non-essential transitions and motion effects.',
      icon: <RotateCcw className="w-5 h-5 text-slate-300" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Settings"
        subtitle="Preferences & local save storage"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10">
        <GlassPanel className="p-5 sm:p-6 divide-y divide-white/10">
          {toggleRows.map((row) => {
            const enabled = profile.settings[row.key];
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
                    <div className="font-display font-semibold text-base text-white">
                      {row.label}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300/75 mt-0.5">
                      {row.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  aria-label={row.label}
                  onClick={() => onUpdateSettings({ [row.key]: !enabled })}
                  className={`relative inline-flex items-center w-14 h-8 rounded-full transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer ${
                    enabled ? 'bg-indigo-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block w-6 h-6 rounded-full bg-white shadow transition-transform duration-150 ${
                      enabled ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </GlassPanel>

        <GlassPanel className="p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-white/8 border border-white/10 flex items-center justify-center text-indigo-300 shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-white">
                Local Save Architecture
              </h3>
              <p className="text-xs sm:text-sm text-slate-300/80">
                Save Schema v{CURRENT_SAVE_VERSION} · Player ID {profile.playerId} ·
                Stored locally on this device with migration safeguards.
              </p>
            </div>
          </div>

          {!confirmReset ? (
            <div className="pt-1">
              <GameButton
                variant="secondary"
                onClick={() => setConfirmReset(true)}
              >
                Reset Local Save Data
              </GameButton>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-red-500/10 border border-red-400/30 space-y-3">
              <p className="text-sm text-red-100">
                Resetting clears your local coins, unlocked levels, and settings on this browser.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <GameButton
                  variant="secondary"
                  onClick={() => {
                    onResetProfile();
                    setConfirmReset(false);
                  }}
                  className="bg-red-600/80 hover:bg-red-600 border-red-400/40"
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
        </GlassPanel>
      </main>
    </div>
  );
};
