import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  Volume2,
  VolumeX,
  Tv,
  QrCode,
  Terminal,
  Activity,
  Layers,
  Smartphone,
  LogOut,
  UserCheck,
  Sliders,
  MoreHorizontal,
  WifiOff,
  Radiation
} from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { TabType } from '../../types/index.js';
import { cn } from '../../lib/utils.js';

interface HeaderProps {
  onToggleCli: () => void;
  isCliOpen: boolean;
}

const NAV: { tab: TabType; label: string; short: string; icon: React.ReactNode }[] = [
  { tab: 'global', label: 'GLOBAL HUD', short: 'HUD', icon: <Activity className="w-4 h-4" /> },
  { tab: 'devices', label: 'DEVICE OPS', short: 'DEVICES', icon: <Layers className="w-4 h-4" /> },
  { tab: 'splash', label: 'SPLASH STUDIO', short: 'SPLASH', icon: <Smartphone className="w-4 h-4" /> },
  { tab: 'configs', label: 'CONFIG MATRIX', short: 'CONFIG', icon: <Sliders className="w-4 h-4" /> }
];

export const Header: React.FC<HeaderProps> = ({ onToggleCli, isCliOpen }) => {
  const {
    activeTab,
    setActiveTab,
    soundEnabled,
    setSoundEnabled,
    crtEnabled,
    setCrtEnabled,
    setQrModalOpen,
    telemetry,
    operator,
    logout,
    error
  } = useDashboard();

  const [utcTime, setUtcTime] = useState<string>('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateTime = () => setUtcTime(new Date().toISOString().slice(11, 19) + ' UTC');
    updateTime();
    const interval = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // close the overflow menu on outside click / Esc
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const killed = Boolean(telemetry?.emergencyKillswitch);
  const demo = telemetry?.dataSource === 'offline';

  const iconBtn =
    'cp-btn !px-0 !min-w-10 sm:!min-w-10 [&>svg]:w-4 [&>svg]:h-4';

  return (
    <>
      <header className="sticky top-0 z-40 bg-cyber-bg/90 backdrop-blur-md border-b border-cyber-line pt-[env(safe-area-inset-top)]">
        <div className="w-full max-w-[1920px] mx-auto px-3 sm:px-5 lg:px-8 h-14 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-6 h-6 text-cyber-green flex-none" aria-hidden />
            <div className="min-w-0 leading-none">
              <span className="font-hud font-bold text-[17px] tracking-[0.12em] text-white animate-glitch block">
                CYBER<span className="text-cyber-green">PROXY</span>
              </span>
              <span className="hidden sm:block text-[9px] tracking-[0.2em] text-cyber-mu mt-1 truncate">
                COMMAND CENTER // v2.5
              </span>
            </div>
            <div className="hidden lg:flex items-center gap-2 text-[11px] text-cyber-mu pl-4 ml-2 border-l border-cyber-line">
              <span className={cn('cp-led', !error && 'animate-led')} data-tone={error ? 'red' : 'green'} aria-hidden />
              <span>
                {telemetry?.activeDevicesCount ?? 0}/{telemetry?.totalDevicesCount ?? 0} NODES SECURED
              </span>
            </div>
          </div>

          {/* Desktop tabs */}
          <nav aria-label="Primary" className="hidden md:flex items-stretch self-stretch">
            {NAV.map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => setActiveTab(item.tab)}
                aria-current={activeTab === item.tab ? 'page' : undefined}
                className="nav-link relative inline-flex items-center gap-2 px-3 lg:px-4 font-hud font-bold text-[11px] lg:text-xs tracking-[0.14em] text-cyber-mu hover:text-cyber-ink transition-colors"
              >
                {item.icon}
                <span className="hidden lg:inline">{item.label}</span>
                <span className="lg:hidden">{item.short}</span>
              </button>
            ))}
          </nav>

          {/* Desktop controls */}
          <div className="hidden md:flex items-center gap-2">
            <span className="hidden xl:inline text-[11px] text-cyber-mu tabular mr-1">{utcTime}</span>
            {operator && (
              <span className="hidden lg:inline-flex cp-tag" data-tone="cyan">
                <UserCheck className="w-3 h-3" aria-hidden />
                <span className="max-w-[90px] truncate normal-case tracking-normal">{operator.username}</span>
              </span>
            )}
            <button type="button" className={iconBtn} data-tone="ghost" onClick={() => setQrModalOpen(true)} aria-label="Open WireGuard and DNS connect QR" title="WireGuard / DNS connect QR">
              <QrCode />
            </button>
            <button type="button" className={iconBtn} data-tone="green" data-variant={isCliOpen ? 'solid' : undefined} onClick={onToggleCli} aria-pressed={isCliOpen} aria-label="Toggle command shell" title="Command shell">
              <Terminal />
            </button>
            <button type="button" className={iconBtn} data-tone="ghost" onClick={() => setSoundEnabled((p) => !p)} aria-pressed={soundEnabled} aria-label="Toggle sound effects" title="Sound">
              {soundEnabled ? <Volume2 className="!text-cyber-green" /> : <VolumeX />}
            </button>
            <button type="button" className={iconBtn} data-tone="ghost" onClick={() => setCrtEnabled((p) => !p)} aria-pressed={crtEnabled} aria-label="Toggle CRT scanlines" title="CRT scanlines">
              <Tv className={crtEnabled ? '!text-cyber-cyan' : ''} />
            </button>
            <button type="button" className="cp-btn" data-tone="red" data-size="sm" onClick={logout} aria-label="Terminate operator session">
              <LogOut className="w-3.5 h-3.5" /> <span className="hidden lg:inline">Exit</span>
            </button>
          </div>

          {/* Mobile overflow */}
          <div className="md:hidden relative" ref={menuRef}>
            <button
              type="button"
              className="cp-btn"
              data-tone="ghost"
              data-size="icon"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="More actions"
              onClick={() => setMenuOpen((o) => !o)}
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            {menuOpen && (
              <div role="menu" className="cp-panel absolute right-0 top-[calc(100%+8px)] w-64 p-1.5 animate-fadeIn">
                {operator && (
                  <div className="px-3 py-2 text-[11px] text-cyber-mu border-b border-cyber-line mb-1 flex items-center gap-2">
                    <UserCheck className="w-3.5 h-3.5 text-cyber-green" aria-hidden /> {operator.username}
                    <span className="ml-auto tabular">{utcTime}</span>
                  </div>
                )}
                {[
                  { label: 'WireGuard / DNS QR', icon: <QrCode className="w-4 h-4" />, run: () => setQrModalOpen(true) },
                  { label: isCliOpen ? 'Close command shell' : 'Command shell', icon: <Terminal className="w-4 h-4" />, run: onToggleCli },
                  { label: soundEnabled ? 'Sound: on' : 'Sound: off', icon: soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />, run: () => setSoundEnabled((p) => !p), keep: true },
                  { label: crtEnabled ? 'CRT scanlines: on' : 'CRT scanlines: off', icon: <Tv className="w-4 h-4" />, run: () => setCrtEnabled((p) => !p), keep: true }
                ].map((it) => (
                  <button
                    key={it.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      it.run();
                      if (!it.keep) setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 min-h-11 text-left text-xs text-cyber-ink hover:bg-cyber-green/10 rounded-sm"
                  >
                    <span className="text-cyber-green">{it.icon}</span>
                    {it.label}
                  </button>
                ))}
                <button
                  type="button"
                  role="menuitem"
                  onClick={logout}
                  className="w-full flex items-center gap-3 px-3 min-h-11 text-left text-xs text-cyber-red hover:bg-cyber-red/10 rounded-sm border-t border-cyber-line mt-1"
                >
                  <LogOut className="w-4 h-4" /> Terminate session
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Status strips */}
        {error && (
          <div role="alert" className="bg-cyber-red/10 border-t border-cyber-red/40 text-cyber-red text-[11px] px-3 py-1.5 flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 flex-none" aria-hidden /> {error}
          </div>
        )}
        {!error && demo && (
          <div role="status" className="bg-cyber-amber/10 border-t border-cyber-amber/40 text-cyber-amber text-[11px] px-3 py-1.5 flex items-center justify-center gap-2 text-center">
            <Radiation className="w-3.5 h-3.5 flex-none" aria-hidden />
            {{
              auth: 'AdGuard rejected the login — set ADGUARD_USER / ADGUARD_PASS in .env to your AdGuard credentials and restart the panel',
              setup: 'AdGuard Home is not set up yet — finish its setup wizard (http://<server>:3000) or wait for auto-setup',
              unreachable: 'AdGuard Home is unreachable — check that the adguardhome container is running'
            }[telemetry?.adguardIssue || 'unreachable']}
          </div>
        )}
        {killed && (
          <div role="alert" className="relative cp-hazard border-t border-cyber-red/60 bg-cyber-red/15 text-cyber-red text-[11px] font-hud font-bold tracking-[0.16em] px-3 py-1.5 text-center">
            ● KILLSWITCH ENGAGED — ALL DNS TRAFFIC IS BEING DROPPED
          </div>
        )}
      </header>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Primary"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-cyber-bg/95 backdrop-blur-md border-t border-cyber-line cp-safe-bottom grid grid-cols-4"
      >
        {NAV.map((item) => {
          const active = activeTab === item.tab;
          return (
            <button
              key={item.tab}
              type="button"
              onClick={() => setActiveTab(item.tab)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 min-h-[56px] font-hud font-bold text-[9.5px] tracking-[0.12em] transition-colors',
                active ? 'text-cyber-green' : 'text-cyber-mu'
              )}
            >
              {active && <span className="absolute top-0 inset-x-4 h-0.5 bg-cyber-green shadow-glow-green" aria-hidden />}
              {item.icon}
              {item.short}
            </button>
          );
        })}
      </nav>
    </>
  );
};
