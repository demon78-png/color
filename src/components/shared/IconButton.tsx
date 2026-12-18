import React from 'react';
import { soundService } from '../../audio/soundService';

export type IconButtonVariant = 'surface' | 'subtle' | 'ghost' | 'danger';
export type IconButtonSize = 'sm' | 'md';

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  active?: boolean;
  silent?: boolean;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  surface:
    'glass-panel-subtle hover:bg-white/12 hover:border-white/20 text-slate-100',
  subtle:
    'bg-white/[0.06] hover:bg-white/[0.13] border border-white/10 hover:border-white/20 text-slate-200',
  ghost:
    'bg-transparent hover:bg-white/10 border border-transparent hover:border-white/12 text-slate-200',
  danger:
    'bg-rose-500/14 hover:bg-rose-500/22 border border-rose-400/30 text-rose-200',
};

const SIZE_CLASSES: Record<IconButtonSize, string> = {
  sm: 'w-10 h-10 rounded-xl',
  md: 'w-11 h-11 rounded-2xl',
};

export const IconButton: React.FC<IconButtonProps> = ({
  variant = 'surface',
  size = 'md',
  active = false,
  silent = false,
  className = '',
  type = 'button',
  onClick,
  children,
  ...props
}) => {
  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!silent) {
      soundService.play('tap');
    }
    onClick?.(event);
  };

  return (
    <button
      type={type}
      onClick={handleClick}
      className={`inline-flex items-center justify-center shrink-0 touch-manipulation transition-[transform,background-color,border-color,color] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b1a] disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${
        active ? 'border-indigo-400/50 bg-indigo-500/20 text-white' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
