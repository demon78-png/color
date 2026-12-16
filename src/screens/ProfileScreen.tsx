import React, { useEffect, useRef, useState } from 'react';
import { Check, User } from 'lucide-react';
import { soundService } from '../audio/soundService';
import { GameButton } from '../components/shared/GameButton';
import { GlassPanel } from '../components/shared/GlassPanel';
import { TopNavHeader } from '../components/shared/TopNavHeader';
import { getModeSummaryStats } from '../progression/levelCatalog';
import type { PlayerProfile } from '../types/profile';
import { formatNumber, formatPlayTime } from '../utils/format';

interface ProfileScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
  onUpdateDisplayName: (name: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  onBack,
  onUpdateDisplayName,
}) => {
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [savedNotice, setSavedNotice] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const waterSummary = getModeSummaryStats(profile.progression.water);
  const ballSummary = getModeSummaryStats(profile.progression.ball);

  const handleSaveName = (event: React.FormEvent) => {
    event.preventDefault();
    onUpdateDisplayName(nameInput);
    soundService.play('reward');
    setSavedNotice(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      savedTimerRef.current = null;
    }, 2000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNavHeader
        title="Player Profile"
        subtitle="Offline-first local profile · No registration required"
        coins={profile.coinBalance}
        onBack={onBack}
      />

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 space-y-5 pb-10 animate-screen-enter">
        {/* Identity & Name Editor */}
        <GlassPanel className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/25 border border-indigo-400/35 flex items-center justify-center text-indigo-200 shrink-0">
                <User className="w-7 h-7" />
              </div>
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
                  {profile.displayName}
                </h2>
                <p className="font-mono-num text-xs sm:text-sm text-slate-300/80 mt-0.5">
                  Player ID: {profile.playerId}
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="flex flex-col sm:flex-row gap-3 pt-2">
            <div className="flex-1">
              <label htmlFor="player-display-name" className="block text-xs text-slate-300 mb-1.5">
                Display Name
              </label>
              <input
                id="player-display-name"
                type="text"
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-white/8 border border-white/15 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                placeholder="Enter player name"
              />
            </div>
            <div className="sm:self-end">
              <GameButton type="submit" variant="primary" fullWidth>
                {savedNotice ? (
                  <>
                    <Check className="w-4 h-4" />
                    Saved
                  </>
                ) : (
                  'Save Name'
                )}
              </GameButton>
            </div>
          </form>
        </GlassPanel>

        {/* Global Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <GlassPanel subtle className="p-4 space-y-1">
            <div className="text-xs text-slate-300/75">Levels Completed</div>
            <div className="font-mono-num text-2xl font-bold text-white">
              {formatNumber(profile.statistics.totalLevelsCompleted)}
            </div>
          </GlassPanel>
          <GlassPanel subtle className="p-4 space-y-1">
            <div className="text-xs text-slate-300/75">Stars Earned</div>
            <div className="font-mono-num text-2xl font-bold text-amber-200">
              {formatNumber(profile.statistics.totalStarsEarned)}
            </div>
          </GlassPanel>
          <GlassPanel subtle className="p-4 space-y-1">
            <div className="text-xs text-slate-300/75">Total Moves</div>
            <div className="font-mono-num text-2xl font-bold text-white">
              {formatNumber(profile.statistics.totalMovesMade)}
            </div>
          </GlassPanel>
          <GlassPanel subtle className="p-4 space-y-1">
            <div className="text-xs text-slate-300/75">Play Time</div>
            <div className="font-mono-num text-2xl font-bold text-white">
              {formatPlayTime(profile.statistics.totalPlayTimeSeconds)}
            </div>
          </GlassPanel>
        </div>

        {/* Mode Progression Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <GlassPanel className="p-5 space-y-2">
            <h3 className="font-display text-lg font-bold text-white">
              Water Sort Progress
            </h3>
            <div className="text-sm text-slate-300 space-y-1">
              <div>Current Level: <span className="font-mono-num text-white">{profile.progression.water.currentLevel}</span></div>
              <div>Highest Unlocked: <span className="font-mono-num text-white">{profile.progression.water.highestUnlockedLevel} / {profile.progression.water.totalConfiguredLevels}</span></div>
              <div>Stars: <span className="font-mono-num text-amber-200">{waterSummary.totalStars} ★</span></div>
            </div>
          </GlassPanel>

          <GlassPanel className="p-5 space-y-2">
            <h3 className="font-display text-lg font-bold text-white">
              Ball Sort Progress
            </h3>
            <div className="text-sm text-slate-300 space-y-1">
              <div>Current Level: <span className="font-mono-num text-white">{profile.progression.ball.currentLevel}</span></div>
              <div>Highest Unlocked: <span className="font-mono-num text-white">{profile.progression.ball.highestUnlockedLevel} / {profile.progression.ball.totalConfiguredLevels}</span></div>
              <div>Stars: <span className="font-mono-num text-amber-200">{ballSummary.totalStars} ★</span></div>
            </div>
          </GlassPanel>
        </div>
      </main>
    </div>
  );
};
