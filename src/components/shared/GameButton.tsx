import React from 'react';
import { soundService } from '../../audio/soundService';

export type ButtonVariant = 'primary' | 'cyan' | 'violet' | 'secondary' | 'ghost';

interface GameButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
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
    'bg-white/10 hover:bg-white/16 text-slate-100 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
  ghost:
    'bg-transparent hover:bg-white/10 text-slate-200 border border-transparent hover:border-white/10',
};

export const GameButton: React.FC<GameButtonProps> = ({
  variant = 'secondary',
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
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-2xl font-medium text-sm sm:text-base whitespace-nowrap shrink-0 transition-[transform,background-color,border-color,box-shadow,opacity] duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b1d] disabled:opacity-45 disabled:pointer-events-none cursor-pointer ${VARIANT_CLASSES[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
