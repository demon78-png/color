import React from 'react';
import {
  Calendar,
  Crown,
  Droplets,
  Flame,
  FlaskConical,
  Orbit,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  AVATAR_DEFINITIONS,
  FRAME_DEFINITIONS,
  type DisplayBadgeItem,
} from '../../profile/profileCustomization';

interface PlayerAvatarProps {
  avatarId: string;
  frameId: string;
  level?: number;
  size?: 'sm' | 'md' | 'lg';
  showLevelTag?: boolean;
}

const SIZE_CLASSES = {
  sm: 'w-11 h-11 rounded-2xl',
  md: 'w-16 h-16 rounded-2xl',
  lg: 'w-20 h-20 sm:w-22 sm:h-22 rounded-3xl',
} as const;

export const AvatarSvgArtwork: React.FC<{
  avatarId: string;
  className?: string;
}> = ({ avatarId, className = 'w-10 h-10' }) => {
  const def =
    AVATAR_DEFINITIONS.find((a) => a.id === avatarId) ?? AVATAR_DEFINITIONS[0];
  const gradId = `avatar-grad-${def.id}`;

  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={def.accentHex} />
          <stop offset="100%" stopColor={def.secondaryHex} />
        </linearGradient>
      </defs>

      {def.id === 'prism_drop' && (
        <g>
          <path
            d="M32 9 C42 22 49 31 49 41 C49 50.5 41.4 56 32 56 C22.6 56 15 50.5 15 41 C15 31 22 22 32 9 Z"
            fill={`url(#${gradId})`}
          />
          <path
            d="M25 36 C25 43 28.5 48 33 50 C26.5 49 22 44 22 37 C22 33 24 29 27 25 C25.5 29 25 32.5 25 36 Z"
            fill="rgba(255,255,255,0.45)"
          />
        </g>
      )}

      {def.id === 'cobalt_sphere' && (
        <g>
          <circle cx="32" cy="32" r="21" fill={`url(#${gradId})`} />
          <ellipse
            cx="24.5"
            cy="23.5"
            rx="7"
            ry="4.5"
            transform="rotate(-32 24.5 23.5)"
            fill="rgba(255,255,255,0.42)"
          />
          <path
            d="M14 37 C21 44 43 44 50 37"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {def.id === 'flask_alchemist' && (
        <g>
          <rect x="26" y="10" width="12" height="5" rx="2" fill="rgba(255,255,255,0.75)" />
          <path
            d="M27 15 H37 V25 L49 47 C50.5 49.8 48.5 54 45 54 H19 C15.5 54 13.5 49.8 15 47 L27 25 Z"
            fill="rgba(255,255,255,0.14)"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M19 44 L23 36 H41 L45 44 C46.2 46.5 44.5 50 42 50 H22 C19.5 50 17.8 46.5 19 44 Z"
            fill={`url(#${gradId})`}
          />
        </g>
      )}

      {def.id === 'amber_flame' && (
        <g>
          <path
            d="M34 9 C40 19 49 26 49 38 C49 48.5 41.2 55 32 55 C22.8 55 15 48.5 15 39 C15 29 22 24 25 18 C26.5 23 29 24.5 31 21 C32.5 18 33 13 34 9 Z"
            fill={`url(#${gradId})`}
          />
          <path
            d="M32 29 C36 34 39 38 39 43 C39 47.5 35.8 51 32 51 C28.2 51 25 47.5 25 43 C25 38 28 34 32 29 Z"
            fill="rgba(255,255,255,0.42)"
          />
        </g>
      )}

      {def.id === 'emerald_orbit' && (
        <g>
          <circle cx="32" cy="32" r="9" fill={`url(#${gradId})`} />
          <ellipse
            cx="32"
            cy="32"
            rx="22"
            ry="10"
            transform="rotate(-28 32 32)"
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="3"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="22"
            ry="10"
            transform="rotate(28 32 32)"
            fill="none"
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="2.4"
          />
        </g>
      )}

      {def.id === 'violet_crown' && (
        <g>
          <path
            d="M12 45 L16 21 L26 32 L32 16 L38 32 L48 21 L52 45 Z"
            fill={`url(#${gradId})`}
            stroke="rgba(255,255,255,0.55)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="14" y="47" width="36" height="6" rx="3" fill="rgba(255,255,255,0.75)" />
          <circle cx="32" cy="14" r="3" fill="#fde68a" />
        </g>
      )}

      {def.id === 'solar_beacon' && (
        <g>
          <circle cx="32" cy="32" r="12" fill={`url(#${gradId})`} />
          <path
            d="M32 8 L36 19 H28 Z M32 56 L36 45 H28 Z M8 32 L19 28 V36 Z M56 32 L45 28 V36 Z"
            fill="rgba(255,255,255,0.8)"
          />
          <circle cx="32" cy="32" r="20" fill="none" stroke={`url(#${gradId})`} strokeWidth="2.2" />
        </g>
      )}

      {def.id === 'aurora_prism' && (
        <g>
          <polygon
            points="32,8 53,24 45,51 19,51 11,24"
            fill={`url(#${gradId})`}
            stroke="rgba(255,255,255,0.6)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="32,16 44,28 32,45 20,28"
            fill="rgba(255,255,255,0.28)"
          />
        </g>
      )}
    </svg>
  );
};

export const DisplayBadgeIcon: React.FC<{
  iconKey: DisplayBadgeItem['iconKey'];
  className?: string;
}> = ({ iconKey, className = 'w-3.5 h-3.5' }) => {
  switch (iconKey) {
    case 'droplet':
      return <Droplets className={className} />;
    case 'orbit':
      return <Orbit className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'flask':
      return <FlaskConical className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'shield_check':
      return <ShieldCheck className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
};

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatarId,
  frameId,
  level,
  size = 'lg',
  showLevelTag = true,
}) => {
  const frameDef =
    FRAME_DEFINITIONS.find((f) => f.id === frameId) ?? FRAME_DEFINITIONS[0];

  const svgSizeClass =
    size === 'sm' ? 'w-7 h-7' : size === 'md' ? 'w-11 h-11' : 'w-13 h-13 sm:w-14 sm:h-14';

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${SIZE_CLASSES[size]} ${frameDef.ringClass} ${frameDef.glowClass} bg-slate-950/75 border border-white/10 flex items-center justify-center transition-all duration-200`}
      >
        <AvatarSvgArtwork avatarId={avatarId} className={svgSizeClass} />
      </div>
      {showLevelTag && typeof level === 'number' && (
        <span
          aria-label={`Level ${level}`}
          className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-lg bg-slate-950/95 border border-white/25 font-mono-num text-[11px] font-bold text-white shadow-md"
        >
          Lv.{level}
        </span>
      )}
    </div>
  );
};
