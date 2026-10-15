import React from 'react';
import { cn } from '../../lib/utils.js';

interface StatusBadgeProps {
  status: 'online' | 'offline' | 'bypassed' | 'frozen' | 'allowed' | 'blocked';
  label?: string;
  className?: string;
}

const MAP = {
  online: { text: 'ONLINE', tone: 'green', led: 'green', pulse: true },
  offline: { text: 'OFFLINE', tone: undefined, led: 'off', pulse: false },
  bypassed: { text: 'CARRIER BYPASS', tone: 'red', led: 'red', pulse: false },
  frozen: { text: 'CURFEW ACTIVE', tone: 'amber', led: 'amber', pulse: true },
  allowed: { text: 'ALLOWED', tone: 'cyan', led: 'cyan', pulse: false },
  blocked: { text: 'BLOCKED', tone: 'red', led: 'red', pulse: false }
} as const;

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className }) => {
  const c = MAP[status];
  return (
    <span className={cn('cp-tag', className)} data-tone={c.tone}>
      <span className={cn('cp-led !w-1.5 !h-1.5', c.pulse && 'animate-led')} data-tone={c.led} aria-hidden />
      {label || c.text}
    </span>
  );
};
