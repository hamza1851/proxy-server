import React, { useState } from 'react';
import { useDashboard } from './context/DashboardContext.js';
import { Header } from './components/layout/Header.js';
import { CliTerminal } from './components/layout/CliTerminal.js';
import { MatrixCanvas } from './components/common/MatrixCanvas.js';
import { CrtOverlay } from './components/common/CrtOverlay.js';
import { ErrorBoundary } from './components/common/ErrorBoundary.js';
import { LoginView } from './components/auth/LoginView.js';
import { TelemetryPanel } from './components/global/TelemetryPanel.js';
import { TargetMatrix } from './components/global/TargetMatrix.js';
import { LiveStreamTable } from './components/global/LiveStreamTable.js';
import { GlobalRetentionControl } from './components/global/GlobalRetentionControl.js';
import { DeviceRoster } from './components/devices/DeviceRoster.js';
import { DeviceMonitoring } from './components/devices/DeviceMonitoring.js';
import { DeviceServiceMatrix } from './components/devices/DeviceServiceMatrix.js';
import { DeviceCustomRules } from './components/devices/DeviceCustomRules.js';
import { SplashStudio } from './components/devices/SplashStudio.js';
import { ConfigMatrix } from './components/config/ConfigMatrix.js';
import { QrModal } from './components/modals/QrModal.js';

export const AppContent: React.FC = () => {
  const { activeTab, telemetry, isAuthenticated } = useDashboard();
  const [isCliOpen, setIsCliOpen] = useState<boolean>(false);

  if (!isAuthenticated) {
    return <LoginView />;
  }

  return (
    <div className="relative min-h-screen min-h-[100dvh] flex flex-col bg-cyber-bg text-cyber-ink">
      <MatrixCanvas />
      <CrtOverlay />

      <Header isCliOpen={isCliOpen} onToggleCli={() => setIsCliOpen((prev) => !prev)} />
      <CliTerminal isOpen={isCliOpen} onClose={() => setIsCliOpen(false)} />

      {/* extra bottom padding on mobile so content clears the fixed tab bar */}
      <main className="flex-1 w-full max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-8 pt-5 pb-28 md:pb-8 relative z-10">
        {/* key on the tab → a crash in one tab doesn't poison the others after switching */}
        <ErrorBoundary key={activeTab} fallbackTitle="SUBSYSTEM FAULT">
          {activeTab === 'global' && (
            <div className="space-y-5 animate-fadeIn">
              <TelemetryPanel />
              <div className="grid grid-cols-1 2xl:grid-cols-2 gap-5 items-start">
                <TargetMatrix />
                <GlobalRetentionControl />
              </div>
              <LiveStreamTable />
            </div>
          )}

          {activeTab === 'devices' && (
            <div className="space-y-5 animate-fadeIn">
              <DeviceRoster />
              <DeviceMonitoring />
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                <DeviceServiceMatrix />
                <DeviceCustomRules />
              </div>
            </div>
          )}

          {activeTab === 'splash' && (
            <div className="space-y-5 animate-fadeIn">
              <DeviceRoster />
              <SplashStudio />
            </div>
          )}

          {activeTab === 'configs' && (
            <div className="space-y-5 animate-fadeIn">
              <ConfigMatrix />
            </div>
          )}
        </ErrorBoundary>
      </main>

      <QrModal />

      <footer className="hidden md:block border-t border-cyber-line bg-black/60 px-4 py-3 text-[11px] text-cyber-mu relative z-10">
        <div className="w-full max-w-[1920px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="cp-led" aria-hidden />
            <span>PROXY ENGINE // TLS 1.3 / DoH / WIREGUARD 51820</span>
          </div>
          <div>
            NODE: {telemetry?.system.hostname || 'vps-edge-node'} // ARCH: {telemetry?.system.platform || 'x86_64'}
          </div>
        </div>
      </footer>
    </div>
  );
};
