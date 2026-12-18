import React from 'react';

export type ProgressBarSize = 'xs' | 'sm' | 'md';

interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  barClassName?: string;
  trackClassName?: string;
  size?: ProgressBarSize;
  className?: string;
}

const SIZE_CLASSES: Record<ProgressBarSize, string> = {
  xs: 'h-1.5',
  sm: 'h-2',
  md: 'h-2.5',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  label,
  barClassName = 'bg-gradient-to-r from-indigo-400 via-sky-400 to-purple-400',
  trackClassName = 'bg-white/10 border border-white/[0.06]',
  size = 'sm',
  className = '',
}) => {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value)
    ? Math.max(0, Math.min(safeMax, value))
    : 0;
  const percent = Math.round((safeValue / safeMax) * 100);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={safeValue}
      className={`w-full rounded-full overflow-hidden ${SIZE_CLASSES[size]} ${trackClassName} ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${barClassName}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
};
