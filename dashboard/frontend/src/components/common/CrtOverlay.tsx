import React from 'react';
import { useDashboard } from '../../context/DashboardContext.js';

export const CrtOverlay: React.FC = () => {
  const { crtEnabled } = useDashboard();
  if (!crtEnabled) return null;

  return (
    <div className="pointer-events-none" aria-hidden>
      <div className="crt-scanlines" />
      <div className="crt-vignette" />
      <div className="crt-sweep" />
    </div>
  );
};
