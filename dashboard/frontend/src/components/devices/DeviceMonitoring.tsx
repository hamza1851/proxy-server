import React, { useState } from 'react';
import { Eye, ShieldAlert, Moon, Clock, TrendingUp, Trash2, CheckCircle2, XCircle, Database as DatabaseIcon, X, Crosshair } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { StatCard } from '../common/StatCard.js';
import { Panel } from '../common/Panel.js';
import { formatNumber, errMsg } from '../../lib/utils.js';
import { CurfewEditor } from './CurfewEditor.js';
import { PurgeConfirmModal } from '../modals/PurgeConfirmModal.js';
import { hasManualFreeze } from './DeviceRoster.js';

const pad = (n: number) => String(n).padStart(2, '0');

const DomainBars: React.FC<{ rows: { domain: string; count: number }[]; tone: 'cyan' | 'red'; unit: string }> = ({ rows, tone, unit }) => {
  if (rows.length === 0) return <p className="text-xs text-cyber-mu py-4 text-center">No data yet.</p>;
  const max = Math.max(...rows.map((r) => r.count), 1);
  const color = tone === 'cyan' ? '#4de1ff' : '#ff4a68';
  return (
    <ul className="space-y-2.5">
      {rows.map((item) => (
        <li key={item.domain} className="min-w-0">
          <div className="flex items-center justify-between gap-3 text-xs mb-1">
            <span className="text-cyber-ink truncate" title={item.domain}>
              {item.domain}
            </span>
            <span className={`font-bold tabular flex-none ${tone === 'cyan' ? 'text-cyber-cyan' : 'text-cyber-red'}`}>
              {formatNumber(item.count)} {unit}
            </span>
          </div>
          <div className="cp-bar">
            <span style={{ width: `${(item.count / max) * 100}%`, ['--bar' as string]: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

export const DeviceMonitoring: React.FC = () => {
  const { selectedDevice, selectedMonitoring, freezeDevice, monitoringStorageStats, purgeDeviceLogs } = useDashboard();

  const [isPurgeModalOpen, setIsPurgeModalOpen] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  React.useEffect(() => {
    if (!feedback?.ok) return;
    const t = window.setTimeout(() => setFeedback(null), 8000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  if (!selectedDevice) {
    return (
      <Panel>
        <p className="text-center text-cyber-mu text-xs py-4">SELECT A TARGET DEVICE FROM THE ROSTER TO VIEW TELEMETRY</p>
      </Panel>
    );
  }

  const isCurfewActive = Boolean(selectedDevice.curfew?.active);
  const manual = hasManualFreeze(selectedDevice);
  const scheduledOnly = isCurfewActive && !manual;
  const retentionPolicyDays = monitoringStorageStats?.retentionDays || 90;
  const storedCount = monitoringStorageStats?.devices.find((d) => d.deviceId === selectedDevice.id)?.recordCount ?? 0;
  // Only trust the stats if they belong to the device on screen (avoids flashing the previous device's numbers)
  const stats = selectedMonitoring?.deviceId === selectedDevice.id ? selectedMonitoring : null;
  const demo = stats?.dataSource === 'offline';
  const dash = '—';

  const curfewWindow = selectedDevice.curfew?.enabled
    ? `Schedule ${pad(selectedDevice.curfew.startHour)}:00–${pad(selectedDevice.curfew.endHour)}:00`
    : 'No nightly schedule';

  const handleExecutePurge = async () => {
    setIsExecuting(true);
    try {
      const result = await purgeDeviceLogs(selectedDevice.id, 0);
      setFeedback({ ok: result.success !== false, text: result.message });
      setIsPurgeModalOpen(false);
    } catch (err) {
      setFeedback({ ok: false, text: `Error dropping data: ${errMsg(err, 'server error')}` });
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={`p-3 border rounded-sm flex items-start justify-between gap-3 text-xs animate-fadeIn ${
            feedback.ok ? 'bg-cyber-green/10 border-cyber-green/50 text-cyber-green' : 'bg-cyber-red/10 border-cyber-red/50 text-cyber-red'
          }`}
        >
          <div className="flex items-start gap-2 min-w-0">
            {feedback.ok ? <CheckCircle2 className="w-4 h-4 flex-none" aria-hidden /> : <XCircle className="w-4 h-4 flex-none" aria-hidden />}
            <span className="break-words">{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss message" className="text-cyber-mu hover:text-white -m-2 p-2">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <Panel
        title={`TARGET MONITOR // ${selectedDevice.name}`}
        icon={<Crosshair className="w-4 h-4" />}
        tone="cyan"
        actions={
          <span className="cp-tag" data-tone="cyan">
            <DatabaseIcon className="w-3 h-3" aria-hidden /> DB {formatNumber(storedCount)} logs · {retentionPolicyDays}d
          </span>
        }
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <p className="text-xs text-cyber-mu">
            <span className="text-cyber-cyan font-bold">{selectedDevice.ip}</span> · individual telemetry and enforcement controls.
          </p>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5 bg-black/30 px-2.5 py-1.5 rounded-sm border border-cyber-line">
              <span className="cp-label flex items-center gap-1 mr-1">
                <Moon className="w-3 h-3 text-cyber-amber" aria-hidden /> Curfew
              </span>
              {[15, 30, 60].map((m) => (
                <button key={m} type="button" className="cp-btn" data-tone="amber" data-size="sm" onClick={() => freezeDevice(selectedDevice.id, m)}>
                  {m === 60 ? '1H' : `${m}M`}
                </button>
              ))}
              {manual && (
                <button type="button" className="cp-btn" data-tone="cyan" data-size="sm" onClick={() => freezeDevice(selectedDevice.id, 0)}>
                  Lift
                </button>
              )}
            </div>

            <button type="button" className="cp-btn" data-tone="red" onClick={() => setIsPurgeModalOpen(true)}>
              <Trash2 className="w-3.5 h-3.5" aria-hidden /> Drop monitoring data
            </button>
          </div>
        </div>
      </Panel>

      {demo && (
        <div role="status" className="text-[11px] text-cyber-amber bg-cyber-amber/10 border border-cyber-amber/40 px-3 py-2 rounded-sm">
          AdGuard Home is unreachable — no traffic data available right now.
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard label="24H REQUESTS" value={stats ? formatNumber(stats.totalRequests24h) : dash} subValue="DNS resolutions" icon={<Eye className="w-4 h-4" />} variant="cyan" />
        <StatCard label="24H BLOCKED" value={stats ? formatNumber(stats.blockedRequests24h) : dash} subValue="rules / threats" icon={<ShieldAlert className="w-4 h-4" />} variant="danger" />
        <StatCard
          label="PROXY MODE"
          value={selectedDevice.bypassed ? 'DIRECT' : 'SECURED'}
          subValue={selectedDevice.bypassed ? 'zero filtration' : 'encrypted DoH'}
          icon={<TrendingUp className="w-4 h-4" />}
          variant={selectedDevice.bypassed ? 'danger' : 'green'}
        />
        <StatCard
          label="LOCKDOWN"
          value={isCurfewActive ? 'ACTIVE' : 'OPEN'}
          subValue={
            manual && selectedDevice.curfew?.manualFreezeUntil
              ? `until ${new Date(selectedDevice.curfew.manualFreezeUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : curfewWindow
          }
          icon={<Clock className="w-4 h-4" />}
          variant={isCurfewActive ? 'amber' : 'green'}
        />
      </div>
      <CurfewEditor device={selectedDevice} />
      {scheduledOnly && <p className="text-[11px] text-cyber-amber -mt-2">Locked by the nightly schedule. It lifts automatically at {pad(selectedDevice.curfew.endHour)}:00.</p>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel title="TOP QUERIED // 24H" tone="cyan" icon={<span className="cp-led" data-tone="cyan" />}>
          <DomainBars rows={stats?.topQueried || []} tone="cyan" unit="queries" />
        </Panel>
        <Panel title="TOP BLOCKED // 24H" tone="red" icon={<span className="cp-led" data-tone="red" />}>
          <DomainBars rows={stats?.topBlocked || []} tone="red" unit="blocked" />
        </Panel>
      </div>

      <PurgeConfirmModal
        isOpen={isPurgeModalOpen}
        onClose={() => setIsPurgeModalOpen(false)}
        onConfirm={handleExecutePurge}
        targetName={`${selectedDevice.name} [${selectedDevice.ip}]`}
        timeframeLabel="ALL MONITORING RECORDS (COMPLETE WIPE)"
        isTotalWipe
        isExecuting={isExecuting}
        recordEstimate={storedCount}
      />
    </div>
  );
};
