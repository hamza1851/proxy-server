import React from 'react';
import { cn } from '../../lib/utils.js';

interface PanelProps {
  title?: string;
  icon?: React.ReactNode;
  tone?: 'green' | 'cyan' | 'red' | 'amber';
  actions?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const Panel: React.FC<PanelProps> = ({ title, icon, tone = 'green', actions, className, bodyClassName, children }) => (
  <section data-tone={tone === 'green' ? undefined : tone} className={cn('cp-panel min-w-0', className)}>
    {title && (
      <header className="cp-panel-head">
        <h2 className="cp-panel-title min-w-0">
          {icon && <span className={cn('flex-none', { 'text-cyber-green': tone === 'green', 'text-cyber-cyan': tone === 'cyan', 'text-cyber-red': tone === 'red', 'text-cyber-amber': tone === 'amber' })} aria-hidden>{icon}</span>}
          <span className="truncate">{title}</span>
        </h2>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
    )}
    <div className={cn('p-4', bodyClassName)}>{children}</div>
  </section>
);
