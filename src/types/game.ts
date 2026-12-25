export type GameMode = 'water' | 'ball';

export type AppScreen =
  | 'main_menu'
  | 'mode_select'
  | 'water_sort'
  | 'ball_sort'
  | 'level_select'
  | 'daily_challenge'
  | 'weekly_challenge'
  | 'endless_mode'
  | 'level_mastery'
  | 'rewards'
  | 'achievements'
  | 'profile'
  | 'settings';

export type PuzzleColorId =
  | 'crimson'
  | 'amber'
  | 'emerald'
  | 'azure'
  | 'violet'
  | 'coral'
  | 'teal'
  | 'gold'
  | 'magenta'
  | 'lime'
  | 'indigo'
  | 'silver';

export interface PuzzleColorSwatch {
  id: PuzzleColorId;
  label: string;
  symbol: string;
  base: string;
  light: string;
  dark: string;
  glow: string;
}

export const PUZZLE_PALETTE: Record<PuzzleColorId, PuzzleColorSwatch> = {
  crimson: {
    id: 'crimson',
    label: 'Ruby Red',
    symbol: 'A',
    base: '#ef4444',
    light: '#fca5a5',
    dark: '#991b1b',
    glow: 'rgba(239, 68, 68, 0.4)',
  },
  amber: {
    id: 'amber',
    label: 'Sunset Orange',
    symbol: 'B',
    base: '#f97316',
    light: '#fdba74',
    dark: '#9a3412',
    glow: 'rgba(249, 115, 22, 0.4)',
  },
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    symbol: 'C',
    base: '#10b981',
    light: '#6ee7b7',
    dark: '#065f46',
    glow: 'rgba(16, 185, 129, 0.4)',
  },
  azure: {
    id: 'azure',
    label: 'Cobalt Blue',
    symbol: 'D',
    base: '#3b82f6',
    light: '#93c5fd',
    dark: '#1e40af',
    glow: 'rgba(59, 130, 246, 0.4)',
  },
  violet: {
    id: 'violet',
    label: 'Amethyst',
    symbol: 'E',
    base: '#a855f7',
    light: '#d8b4fe',
    dark: '#6b21a8',
    glow: 'rgba(168, 85, 247, 0.4)',
  },
  coral: {
    id: 'coral',
    label: 'Rose Pink',
    symbol: 'F',
    base: '#ec4899',
    light: '#f9a8d4',
    dark: '#9d174d',
    glow: 'rgba(236, 72, 153, 0.4)',
  },
  teal: {
    id: 'teal',
    label: 'Cyan Mist',
    symbol: 'G',
    base: '#06b6d4',
    light: '#67e8f9',
    dark: '#155e75',
    glow: 'rgba(6, 182, 212, 0.4)',
  },
  gold: {
    id: 'gold',
    label: 'Solar Gold',
    symbol: 'H',
    base: '#eab308',
    light: '#fde047',
    dark: '#854d0e',
    glow: 'rgba(234, 179, 8, 0.4)',
  },
  magenta: {
    id: 'magenta',
    label: 'Plum Berry',
    symbol: 'I',
    base: '#d946ef',
    light: '#f0abfc',
    dark: '#86198f',
    glow: 'rgba(217, 70, 239, 0.4)',
  },
  lime: {
    id: 'lime',
    label: 'Spring Lime',
    symbol: 'J',
    base: '#84cc16',
    light: '#bef264',
    dark: '#3f6212',
    glow: 'rgba(132, 204, 22, 0.4)',
  },
  indigo: {
    id: 'indigo',
    label: 'Deep Indigo',
    symbol: 'K',
    base: '#6366f1',
    light: '#a5b4fc',
    dark: '#3730a3',
    glow: 'rgba(99, 102, 241, 0.4)',
  },
  silver: {
    id: 'silver',
    label: 'Pearl Slate',
    symbol: 'L',
    base: '#94a3b8',
    light: '#e2e8f0',
    dark: '#475569',
    glow: 'rgba(148, 163, 184, 0.35)',
  },
};
