import React from 'react';
import { cn } from '../../lib/utils.js';

type Tone = 'green' | 'cyan' | 'danger' | 'amber' | 'purple';

interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon?: React.ReactNode;
  trend?: 'up' | 'down' | 'neutral';
  variant?: Tone;
  /** 0-100, renders a bar under the value */
  progress?: number;
  className?: string;
}

const TEXT: Record<Tone, string> = {
  green: 'text-cyber-green',
  cyan: 'text-cyber-cyan',
  danger: 'text-cyber-red',
  amber: 'text-cyber-amber',
  purple: 'text-cyber-amber' // legacy alias – the purple accent was retired
};
const BAR: Record<Tone, string> = {
  green: '#3dffa2',
  cyan: '#4de1ff',
  danger: '#ff4a68',
  amber: '#ffb53d',
  purple: '#ffb53d'
};

export const StatCard: React.FC<StatCardProps> = ({ label, value, subValue, icon, variant = 'cyan', progress, className }) => {
  const tone = variant === 'danger' ? 'red' : variant === 'purple' ? 'amber' : variant === 'green' ? undefined : variant;
  return (
    <div data-tone={tone} className={cn('cp-panel p-4 min-w-0 overflow-hidden transition-shadow hover:shadow-glow-cyan/10', className)}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <span className="cp-label truncate">{label}</span>
        {icon && <span className={cn('opacity-80 flex-none', TEXT[variant])} aria-hidden>{icon}</span>}
      </div>
      <div className={cn('font-hud font-bold tracking-tight tabular text-xl sm:text-2xl leading-tight break-words', TEXT[variant])}>{value}</div>
      {subValue && <div className="text-[11px] text-cyber-mu truncate mt-0.5">{subValue}</div>}
      {typeof progress === 'number' && (
        <div className="cp-bar mt-3" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
          <span style={{ width: `${Math.min(100, Math.max(0, progress))}%`, ['--bar' as string]: BAR[variant] }} />
        </div>
      )}
    </div>
  );
};
