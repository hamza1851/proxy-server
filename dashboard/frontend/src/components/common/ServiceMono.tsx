import React from 'react';
import { cn } from '../../lib/utils.js';
import type { ServiceDef } from '../../lib/services.js';

const TONE = {
  green: 'text-cyber-green border-cyber-green/40 bg-cyber-green/10',
  cyan: 'text-cyber-cyan border-cyber-cyan/40 bg-cyber-cyan/10',
  red: 'text-cyber-red border-cyber-red/40 bg-cyber-red/10',
  amber: 'text-cyber-amber border-cyber-amber/40 bg-cyber-amber/10'
} as const;

export const ServiceMono: React.FC<{ service: ServiceDef; className?: string }> = ({ service, className }) => (
  <span
    aria-hidden
    className={cn(
      'inline-flex items-center justify-center w-9 h-9 flex-none rounded-sm border font-hud font-bold text-[11px] tracking-wider',
      TONE[service.tone],
      className
    )}
  >
    {service.mono}
  </span>
);
