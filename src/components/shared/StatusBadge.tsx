import React from 'react';

export type StatusBadgeTone = 'ready' | 'success' | 'accent' | 'warning' | 'neutral';

interface StatusBadgeProps {
  tone?: StatusBadgeTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusBadgeTone, string> = {
  ready: 'bg-emerald-500/14 border-emerald-400/30 text-emerald-200',
  success: 'bg-sky-500/14 border-sky-400/30 text-sky-200',
  accent: 'bg-indigo-500/16 border-indigo-400/30 text-indigo-200',
  warning: 'bg-amber-500/14 border-amber-400/30 text-amber-200',
  neutral: 'bg-white/[0.06] border-white/12 text-slate-300',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  icon,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon && <span className="shrink-0" aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
