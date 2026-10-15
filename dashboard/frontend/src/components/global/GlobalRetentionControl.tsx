import React, { useState, useMemo } from 'react';
import { Database, Trash2, Search, Clock, HardDrive, AlertTriangle, CheckCircle2, XCircle, RefreshCw, ExternalLink, ShieldAlert, Server, X } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { StatCard } from '../common/StatCard.js';
import { Panel } from '../common/Panel.js';
import { formatNumber, errMsg } from '../../lib/utils.js';
import { PurgeConfirmModal } from '../modals/PurgeConfirmModal.js';

type Timeframe = 'policy' | '30' | '7' | 'all';

const humanSpan = (days: number): string => {
  if (days >= 365 && days % 365 === 0) return `${days / 365} YR`;
  if (days >= 30) return `~${Math.round(days / 30)} MO`;
  return `${days} D`;
};

export const GlobalRetentionControl: React.FC = () => {
  const { devices, monitoringStorageStats, refreshMonitoringStats, purgeGlobalLogs, setActiveTab } = useDashboard();

  const [selectedTargetId, setSelectedTargetId] = useState<string>('all');
  const [deviceSearchQuery, setDeviceSearchQuery] = useState<string>('');
  const [timeframeOption, setTimeframeOption] = useState<Timeframe>('policy');
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const retentionDays = monitoringStorageStats?.retentionDays || 90;

  const filteredDevices = useMemo(() => {
    const query = deviceSearchQuery.trim().toLowerCase();
    if (!query) return devices;
    return devices.filter((d) => d.name.toLowerCase().includes(query) || d.ip.toLowerCase().includes(query) || d.os.toLowerCase().includes(query));
  }, [devices, deviceSearchQuery]);

  // If the chosen device gets filtered out of the dropdown, keep it visible so the <select> stays truthful
  const selectableDevices = useMemo(() => {
    if (selectedTargetId === 'all' || filteredDevices.some((d) => d.id === selectedTargetId)) return filteredDevices;
    const sel = devices.find((d) => d.id === selectedTargetId);
    return sel ? [sel, ...filteredDevices] : filteredDevices;
  }, [filteredDevices, devices, selectedTargetId]);

  const targetDevice = useMemo(() => (selectedTargetId === 'all' ? null : devices.find((d) => d.id === selectedTargetId) || null), [devices, selectedTargetId]);

  const targetName = targetDevice ? `${targetDevice.name} [${targetDevice.ip}]` : 'ALL DEVICES (GLOBAL)';

  const getOlderThanDays = (): number => {
    if (timeframeOption === 'all') return 0; // backend: 0 = purge everything for the target
    if (timeframeOption === '30') return 30;
    if (timeframeOption === '7') return 7;
    return retentionDays;
  };

  const timeframeLabel = useMemo(() => {
    if (timeframeOption === 'all') return 'ALL LOGS (COMPLETE WIPE)';
    if (timeframeOption === '30') return 'OLDER THAN 30 DAYS';
    if (timeframeOption === '7') return 'OLDER THAN 7 DAYS';
    return `OLDER THAN POLICY (${retentionDays} DAYS)`;
  }, [timeframeOption, retentionDays]);

  const recordEstimate = useMemo(() => {
    if (selectedTargetId === 'all') return monitoringStorageStats?.totalRecords || 0;
    return monitoringStorageStats?.devices.find((d) => d.deviceId === selectedTargetId)?.recordCount || 0;
  }, [selectedTargetId, monitoringStorageStats]);

  const handleExecutePurge = async () => {
    setIsExecuting(true);
    try {
      const result = await purgeGlobalLogs({
        deviceId: selectedTargetId !== 'all' ? selectedTargetId : undefined,
        olderThanDays: getOlderThanDays()
      });
      setFeedback({ ok: result.success !== false, text: result.message });
      setIsConfirmModalOpen(false);
    } catch (err) {
      // keep the modal open on failure so the operator can retry; show the error in the banner
      setFeedback({ ok: false, text: `Purge failed: ${errMsg(err, 'server communication error')}` });
    } finally {
      setIsExecuting(false);
    }
  };

  // auto-dismiss successes only
  React.useEffect(() => {
    if (!feedback?.ok) return;
    const t = window.setTimeout(() => setFeedback(null), 9000);
    return () => window.clearTimeout(t);
  }, [feedback]);

  const handleQuickDevicePurge = (devId: string) => {
    setSelectedTargetId(devId);
    setTimeframeOption('all'); // wipe every record for that device
    setIsConfirmModalOpen(true);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshMonitoringStats();
    setRefreshing(false);
  };

  const daysAgo = (iso: string | null): string => {
    if (!iso) return 'No records stored';
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return '—';
    return `${Math.max(0, Math.floor((Date.now() - t) / 86400000))} days ago`;
  };

  return (
    <Panel
      title="DATA RETENTION & PURGE ENGINE"
      icon={<Database className="w-4 h-4" />}
      tone="cyan"
      actions={
        <>
          <button type="button" onClick={() => setActiveTab('configs')} className="cp-tag hover:brightness-125 cursor-pointer min-h-8" data-tone="cyan" title="Edit DATA_RETENTION_DAYS in Config Matrix">
            <Clock className="w-3 h-3" aria-hidden /> Policy: {retentionDays}d ({humanSpan(retentionDays)}) <ExternalLink className="w-3 h-3" aria-hidden />
          </button>
          <button type="button" className="cp-btn" data-tone="ghost" data-size="icon" onClick={handleRefresh} aria-label="Refresh retention metrics" disabled={refreshing}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </>
      }
      bodyClassName="space-y-5"
    >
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
          <button type="button" onClick={() => setFeedback(null)} className="text-cyber-mu hover:text-white -m-2 p-2" aria-label="Dismiss message">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard label="RETAINED LOGS" value={formatNumber(monitoringStorageStats?.totalRecords || 0)} subValue="in DB" icon={<HardDrive className="w-4 h-4" />} variant="cyan" />
        <StatCard label="POLICY" value={`${retentionDays}d`} subValue={humanSpan(retentionDays)} icon={<Clock className="w-4 h-4" />} variant="green" />
        <StatCard
          label="EXPIRED"
          value={formatNumber(monitoringStorageStats?.expiredRecordsCount || 0)}
          subValue={`> ${retentionDays} days`}
          icon={<AlertTriangle className="w-4 h-4" />}
          variant={monitoringStorageStats?.expiredRecordsCount ? 'danger' : 'green'}
        />
        <StatCard
          label="OLDEST RECORD"
          value={monitoringStorageStats?.oldestRecord ? monitoringStorageStats.oldestRecord.slice(0, 10) : 'N/A'}
          subValue={daysAgo(monitoringStorageStats?.oldestRecord || null)}
          icon={<Server className="w-4 h-4" />}
          variant="cyan"
        />
      </div>

      <div data-tone="red" className="p-4 bg-black/30 border border-cyber-red/25 rounded-sm space-y-4">
        <h3 className="font-hud font-bold text-xs tracking-[0.16em] text-cyber-red flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" aria-hidden /> TARGETED PURGE RUNNER
        </h3>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-5 space-y-2">
            <label htmlFor="purge-search" className="cp-label flex justify-between">
              <span>Target device</span>
              <span className="text-cyber-cyan normal-case tracking-normal">{filteredDevices.length} available</span>
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyber-mu pointer-events-none" aria-hidden />
              <input id="purge-search" type="search" placeholder="Search name or IP…" value={deviceSearchQuery} onChange={(e) => setDeviceSearchQuery(e.target.value)} className="cp-input !pl-9" />
            </div>
            <select value={selectedTargetId} onChange={(e) => setSelectedTargetId(e.target.value)} className="cp-input" aria-label="Purge target">
              <option value="all">⚡ ALL DEVICES (GLOBAL SWEEP)</option>
              {selectableDevices.map((d) => {
                const count = monitoringStorageStats?.devices.find((s) => s.deviceId === d.id)?.recordCount || 0;
                return (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.ip}) — {count} logs
                  </option>
                );
              })}
            </select>
          </div>

          <div className="lg:col-span-4 space-y-2">
            <label htmlFor="purge-horizon" className="cp-label block">
              Retention horizon
            </label>
            <select id="purge-horizon" value={timeframeOption} onChange={(e) => setTimeframeOption(e.target.value as Timeframe)} className="cp-input">
              <option value="policy">Older than policy ({retentionDays} days) — default</option>
              <option value="30">Older than 30 days</option>
              <option value="7">Older than 7 days</option>
              <option value="all">⚠ PURGE ALL DATA for target</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <button type="button" className="cp-btn w-full" data-tone="red" onClick={() => setIsConfirmModalOpen(true)}>
              <Trash2 className="w-4 h-4" aria-hidden /> Execute purge
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="cp-label flex items-center gap-2 !text-cyber-ink">
          <HardDrive className="w-3.5 h-3.5 text-cyber-cyan" aria-hidden /> Device storage breakdown
        </h3>

        <div className="overflow-x-auto border border-cyber-line rounded-sm">
          <table className="cp-table min-w-[560px]">
            <thead>
              <tr>
                <th>Device</th>
                <th>IP</th>
                <th>Retained logs</th>
                <th>Policy</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(monitoringStorageStats?.devices || []).map((devStat) => (
                <tr key={devStat.deviceId}>
                  <td className="font-semibold text-white">{devStat.deviceName}</td>
                  <td className="text-cyber-mu">{devStat.clientIp}</td>
                  <td className="font-bold text-cyber-cyan tabular">{formatNumber(devStat.recordCount)}</td>
                  <td>
                    <span className="cp-tag" data-tone="green">
                      Retained · {retentionDays}d
                    </span>
                  </td>
                  <td className="text-right">
                    <button type="button" className="cp-btn" data-tone="red" data-size="sm" onClick={() => handleQuickDevicePurge(devStat.deviceId)} aria-label={`Drop all data for ${devStat.deviceName}`}>
                      <Trash2 className="w-3 h-3" aria-hidden /> Drop data
                    </button>
                  </td>
                </tr>
              ))}
              {(monitoringStorageStats?.devices || []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-cyber-mu">
                    No device storage records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PurgeConfirmModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={handleExecutePurge}
        targetName={targetName}
        timeframeLabel={timeframeLabel}
        isTotalWipe={timeframeOption === 'all'}
        isExecuting={isExecuting}
        recordEstimate={recordEstimate}
      />
    </Panel>
  );
};
