import React from 'react';
import { computeProgressBarMetrics } from '../../utils/a11yPreferences';

export type ProgressBarSize = 'xs' | 'sm' | 'md';

interface ProgressBarProps {
  value: number;
  max?: number;
  label: string;
  valueText?: string;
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
  valueText,
  barClassName = 'bg-gradient-to-r from-indigo-400 via-sky-400 to-purple-400',
  trackClassName = 'bg-white/10 border border-white/[0.06]',
  size = 'sm',
  className = '',
}) => {
  const metrics = computeProgressBarMetrics(value, max, valueText);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={metrics.safeMax}
      aria-valuenow={metrics.safeValue}
      aria-valuetext={metrics.valueText}
      className={`w-full rounded-full overflow-hidden ${SIZE_CLASSES[size]} ${trackClassName} ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${barClassName}`}
        style={{ width: `${metrics.percent}%` }}
      />
    </div>
  );
};
