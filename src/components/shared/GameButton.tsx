import React from 'react';
import { soundService } from '../../audio/soundService';

export type ButtonVariant = 'primary' | 'cyan' | 'violet' | 'secondary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface GameButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  silent?: boolean;
  children: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'btn-glossy-primary text-white border border-indigo-300/25',
  cyan:
    'btn-glossy-cyan text-white border border-sky-300/25',
  violet:
    'btn-glossy-violet text-white border border-purple-300/25',
  secondary:
    'bg-white/[0.09] hover:bg-white/[0.15] text-slate-100 border border-white/14 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]',
  ghost:
    'bg-transparent hover:bg-white/10 text-slate-200 border border-transparent hover:border-white/12',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-4 py-2 text-xs sm:text-sm rounded-xl',
  md: 'min-h-[44px] px-5 py-2.5 text-sm sm:text-base rounded-2xl',
  lg: 'min-h-[48px] px-6 py-3 text-base rounded-2xl',
};

export const GameButton: React.FC<GameButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  silent = false,
  className = '',
  children,
  type = 'button',
  onClick,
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
      className={`inline-flex items-center justify-center gap-2 font-medium whitespace-nowrap shrink-0 touch-manipulation transition-[transform,background-color,border-color,box-shadow,opacity] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b1a] disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
