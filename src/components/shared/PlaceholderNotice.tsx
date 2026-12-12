import React from 'react';
import { Info } from 'lucide-react';
import { GlassPanel } from './GlassPanel';

interface PlaceholderNoticeProps {
  milestoneLabel: string;
  title: string;
  description: string;
  plannedScope?: string[];
}

export const PlaceholderNotice: React.FC<PlaceholderNoticeProps> = ({
  milestoneLabel,
  title,
  description,
  plannedScope = [],
}) => {
  return (
    <GlassPanel className="p-6 sm:p-8 border-indigo-400/20">
      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0 text-indigo-300">
          <Info className="w-5 h-5" />
        </div>
        <div className="space-y-3 min-w-0 flex-1">
          <div>
            <p className="text-xs font-medium text-indigo-300 tracking-wide">
              {milestoneLabel}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-1">
              {title}
            </h2>
          </div>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
            {description}
          </p>
          {plannedScope.length > 0 && (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {plannedScope.map((item) => (
                <li
                  key={item}
                  className="text-sm text-slate-200/90 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5"
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </GlassPanel>
  );
};
