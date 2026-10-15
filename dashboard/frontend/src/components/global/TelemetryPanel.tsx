import React from 'react';
import { Cpu, HardDrive, Clock, ShieldX, Radio, AlertOctagon, Power } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { StatCard } from '../common/StatCard.js';
import { formatNumber, formatUptime } from '../../lib/utils.js';

export const TelemetryPanel: React.FC = () => {
  const { telemetry, toggleKillswitch, loading } = useDashboard();
  const [busy, setBusy] = React.useState(false);
  const [armed, setArmed] = React.useState(false);

  const isKillswitchActive = Boolean(telemetry?.emergencyKillswitch);
  const ready = Boolean(telemetry);

  // Engaging the killswitch drops *all* DNS – require a deliberate second tap. Releasing is one tap.
  React.useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);

  const onKillswitch = async () => {
    if (!isKillswitchActive && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    setBusy(true);
    try {
      await toggleKillswitch();
    } finally {
      setBusy(false);
    }
  };

  const mem = telemetry?.system.memoryUsage;
  const dash = '—';

  return (
    <div className="space-y-4">
      {isKillswitchActive && (
        <div
          role="alert"
          data-tone="red"
          className="cp-panel cp-hazard p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-glow-red"
        >
          <div className="flex items-center gap-3 min-w-0">
            <AlertOctagon className="w-8 h-8 flex-none text-cyber-red animate-led" aria-hidden />
            <div className="min-w-0">
              <div className="font-hud font-bold text-sm tracking-[0.16em] text-cyber-red">EMERGENCY MASTER KILLSWITCH ENGAGED</div>
              <div className="text-xs text-cyber-ink/80">All DNS resolution is being refused. Devices have no internet until you disengage.</div>
            </div>
          </div>
          <button type="button" className="cp-btn" data-tone="red" data-variant="solid" onClick={onKillswitch} disabled={busy}>
            {busy ? 'Working…' : 'Disengage'}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <StatCard
          label="CPU LOAD"
          value={ready ? `${telemetry!.system.cpuUsage}%` : dash}
          subValue={telemetry?.system.platform}
          progress={telemetry?.system.cpuUsage}
          icon={<Cpu className="w-4 h-4" />}
          variant="cyan"
        />
        <StatCard
          label="RAM USAGE"
          value={ready && mem ? `${mem.percentage}%` : dash}
          subValue={mem ? `${mem.used}/${mem.total} MB` : undefined}
          progress={mem?.percentage}
          icon={<HardDrive className="w-4 h-4" />}
          variant="cyan"
        />
        <StatCard
          label="PROXY UPTIME"
          value={ready ? formatUptime(telemetry!.system.uptime) : dash}
          subValue={telemetry?.system.hostname}
          icon={<Clock className="w-4 h-4" />}
          variant="green"
        />
        <StatCard
          label="TOTAL QUERIES"
          value={ready ? formatNumber(telemetry!.dns.totalQueries) : dash}
          subValue={ready && telemetry!.dns.avgLatencyMs > 0 ? `${telemetry!.dns.avgLatencyMs}ms avg` : undefined}
          icon={<Radio className="w-4 h-4" />}
          variant="cyan"
        />
        <StatCard
          label="BLOCKED RATE"
          value={ready ? `${telemetry!.dns.blockRate}%` : dash}
          subValue={ready ? `${formatNumber(telemetry!.dns.blockedQueries)} dropped` : undefined}
          progress={telemetry?.dns.blockRate}
          icon={<ShieldX className="w-4 h-4" />}
          variant="danger"
        />

        {/* Master killswitch */}
        <div data-tone="red" className="cp-panel col-span-2 md:col-span-1 p-3.5 flex flex-col justify-between gap-2 min-w-0">
          <div className="flex items-center justify-between">
            <span className="cp-label">KILLSWITCH</span>
            <AlertOctagon className={`w-4 h-4 ${isKillswitchActive ? 'text-cyber-red animate-led' : 'text-cyber-dim'}`} aria-hidden />
          </div>
          <button
            type="button"
            onClick={onKillswitch}
            disabled={busy || loading || !ready}
            aria-pressed={isKillswitchActive}
            className="cp-btn w-full"
            data-tone="red"
            data-variant={isKillswitchActive || armed ? 'solid' : undefined}
          >
            <Power className="w-3.5 h-3.5" aria-hidden />
            {isKillswitchActive ? 'Active — release' : armed ? 'Tap again to confirm' : 'Engage'}
          </button>
          <span className="text-[10px] text-cyber-mu text-center">Drops all DNS · double-tap to engage</span>
        </div>
      </div>
    </div>
  );
};
