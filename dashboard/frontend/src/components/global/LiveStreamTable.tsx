import React, { useMemo, useState } from 'react';
import { Activity, Filter, Search, ShieldAlert } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { StatusBadge } from '../common/StatusBadge.js';
import { Panel } from '../common/Panel.js';
import { QueryLogEntry } from '../../types/index.js';
import { formatMs } from '../../lib/utils.js';

const MAX_ROWS = 100;

export const LiveStreamTable: React.FC = () => {
  const { queries, devices, updateDeviceRules, telemetry } = useDashboard();
  const [deviceFilter, setDeviceFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [pending, setPending] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return queries
      .filter((q) => (deviceFilter === 'all' || q.clientIp === deviceFilter) && (!needle || q.question.toLowerCase().includes(needle)))
      .slice(0, MAX_ROWS);
  }, [queries, deviceFilter, searchTerm]);

  // Block on the device that actually made the request (not whichever device is selected elsewhere)
  const deviceFor = (entry: QueryLogEntry) => devices.find((d) => d.ip === entry.clientIp);

  const quickBlock = async (entry: QueryLogEntry) => {
    const dev = deviceFor(entry);
    if (!dev) return;
    const current = dev.customRules || [];
    if (current.includes(entry.question)) return;
    setPending(entry.id);
    try {
      await updateDeviceRules(dev.id, dev.blockedServices || [], [...current, entry.question]);
    } finally {
      setPending(null);
    }
  };

  const BlockBtn: React.FC<{ entry: QueryLogEntry }> = ({ entry }) => {
    const dev = deviceFor(entry);
    const already = dev?.customRules?.includes(entry.question);
    if (entry.status === 'blocked') return null;
    return (
      <button
        type="button"
        className="cp-btn"
        data-tone="red"
        data-size="sm"
        disabled={!dev || already || pending === entry.id}
        onClick={() => quickBlock(entry)}
        title={!dev ? 'Client is not a registered device' : already ? 'Already blocked on this device' : `Block on ${dev.name}`}
        aria-label={`Block ${entry.question}${dev ? ` on ${dev.name}` : ''}`}
      >
        <ShieldAlert className="w-3 h-3" aria-hidden /> {already ? 'Blocked' : 'Block'}
      </button>
    );
  };

  return (
    <Panel
      title="LIVE TELEMETRY STREAM"
      icon={<Activity className="w-4 h-4 animate-led" />}
      actions={
        <>
          {telemetry?.dataSource === 'offline' && <span className="cp-tag" data-tone="amber">AdGuard offline</span>}
          <span className="hidden sm:inline text-[11px] text-cyber-mu tabular">{filtered.length} / {queries.length} rows</span>
        </>
      }
      bodyClassName="p-0"
    >
      <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-2 border-b border-cyber-line">
        <div className="relative">
          <Filter className="w-3.5 h-3.5 text-cyber-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />
          <select value={deviceFilter} onChange={(e) => setDeviceFilter(e.target.value)} className="cp-input !pl-9 sm:min-w-[240px]" aria-label="Filter by device">
            <option value="all">ALL DEVICES</option>
            {devices.map((d) => (
              <option key={d.id} value={d.ip}>
                {d.name} ({d.ip})
              </option>
            ))}
          </select>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-cyber-mu absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />
          <input type="search" placeholder="Search domain…" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="cp-input !pl-9" aria-label="Search domains" />
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-center py-10 text-cyber-mu text-xs">No telemetry logged matching current filter criteria.</p>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto max-h-[560px] cp-scroll-y">
            <table className="cp-table">
              <thead className="sticky top-0 bg-cyber-panel z-10">
                <tr>
                  <th>Time</th>
                  <th>Client</th>
                  <th>Domain</th>
                  <th>Status</th>
                  <th>Filter reason</th>
                  <th>Latency</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const isBlocked = entry.status === 'blocked';
                  return (
                    <tr key={entry.id}>
                      <td className="text-cyber-mu whitespace-nowrap tabular">{new Date(entry.time).toLocaleTimeString()}</td>
                      <td className="whitespace-nowrap">
                        <div className="font-semibold">{entry.clientName}</div>
                        <div className="text-[10px] text-cyber-dim">{entry.clientIp}</div>
                      </td>
                      <td className="text-cyber-cyan font-bold max-w-[320px] truncate" title={entry.question}>
                        {entry.question}
                      </td>
                      <td>
                        <StatusBadge status={isBlocked ? 'blocked' : 'allowed'} label={isBlocked ? 'DROPPED' : 'RESOLVED'} />
                      </td>
                      <td className="text-cyber-mu text-[11px] max-w-[220px] truncate" title={entry.reason || 'Upstream'}>
                        {entry.reason || 'Upstream'}
                      </td>
                      <td className="text-cyber-mu whitespace-nowrap tabular">{formatMs(entry.elapsedMs)}</td>
                      <td className="text-right whitespace-nowrap">
                        <BlockBtn entry={entry} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="md:hidden divide-y divide-cyber-line max-h-[640px] cp-scroll-y">
            {filtered.map((entry) => {
              const isBlocked = entry.status === 'blocked';
              return (
                <li key={entry.id} className="px-3 py-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-cyber-cyan font-bold text-[13px] break-all">{entry.question}</span>
                    <StatusBadge status={isBlocked ? 'blocked' : 'allowed'} label={isBlocked ? 'DROPPED' : 'OK'} />
                  </div>
                  <div className="text-[11px] text-cyber-mu flex flex-wrap gap-x-3 gap-y-0.5 tabular">
                    <span>{new Date(entry.time).toLocaleTimeString()}</span>
                    <span>{entry.clientName}</span>
                    <span>{formatMs(entry.elapsedMs)}</span>
                    {entry.reason && <span className="text-cyber-dim">{entry.reason}</span>}
                  </div>
                  {!isBlocked && (
                    <div>
                      <BlockBtn entry={entry} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
};
