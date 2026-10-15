import React, { useEffect, useState } from 'react';
import { useDashboard } from '../../context/DashboardContext.js';
import { CustomSplashConfig } from '../../types/index.js';
import { DEFAULT_SPLASH, isSafeImageUrl } from './splashDefaults.js';

interface PhoneMockupProps {
  /** Draft being edited. Falls back to the device's saved splash. */
  splash?: CustomSplashConfig;
}

export const PhoneMockup: React.FC<PhoneMockupProps> = ({ splash: draft }) => {
  const { selectedDevice } = useDashboard();
  const splash = draft || selectedDevice?.customSplash || DEFAULT_SPLASH;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => setImgFailed(false), [splash.imageUrl]);

  const showImage = Boolean(splash.imageUrl) && isSafeImageUrl(splash.imageUrl) && !imgFailed;

  return (
    <div className="flex flex-col items-center w-full">
      <div className="cp-label mb-3 flex items-center gap-2 text-center">
        <span className="cp-led animate-led" aria-hidden />
        Live preview · {selectedDevice?.name || 'simulator'}
      </div>

      <div className="phone-frame" role="img" aria-label="Preview of the lockout page as seen on the device">
        <div className="phone-notch" />
        <div className="phone-screen">
          {!splash.enabled ? (
            <div className="text-cyber-mu text-xs text-center px-4">[NXDOMAIN // generic lookup failure]</div>
          ) : (
            <div className="w-full space-y-3 text-center">
              <span className="text-5xl block animate-float" aria-hidden>
                {splash.badge || '⛔'}
              </span>
              <h3 className="font-hud font-bold text-[13px] text-cyber-red tracking-[0.12em] leading-snug break-words">{splash.title || 'SECURITY LOCKOUT'}</h3>
              <div className="inline-block bg-cyber-red/10 border border-cyber-red/30 text-cyber-red text-[10px] px-2 py-0.5 rounded-sm">TARGET: tiktok.com</div>
              {showImage && (
                <div className="w-full h-24 rounded-sm overflow-hidden border border-cyber-line">
                  <img src={splash.imageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" onError={() => setImgFailed(true)} />
                </div>
              )}
              <p className="text-[11px] text-cyber-mu leading-relaxed break-words">{splash.message || 'Access denied by network policy.'}</p>
              <div className="pt-3 border-t border-cyber-line text-[9px] text-cyber-dim flex justify-between gap-2">
                <span className="truncate">DEV: {selectedDevice?.name || 'PHONE'}</span>
                <span className="flex-none">IP: {selectedDevice?.ip || '10.8.0.2'}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
