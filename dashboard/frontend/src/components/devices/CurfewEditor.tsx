import React, { useEffect, useState } from 'react';
import { Moon } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { Device } from '../../types/index.js';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const pad = (n: number) => String(n).padStart(2, '0');

/** Nightly schedule: while active, AdGuard blocks every DNS query from this device (enforced server-side). */
export const CurfewEditor: React.FC<{ device: Device }> = ({ device }) => {
  const { setDeviceCurfew } = useDashboard();
  const c = device.curfew;
  const [enabled, setEnabled] = useState(Boolean(c?.enabled));
  const [start, setStart] = useState(c?.startHour ?? 23);
  const [end, setEnd] = useState(c?.endHour ?? 6);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEnabled(Boolean(c?.enabled));
    setStart(c?.startHour ?? 23);
    setEnd(c?.endHour ?? 6);
  }, [device.id, c?.enabled, c?.startHour, c?.endHour]);

  const invalid = start === end;
  const dirty = enabled !== Boolean(c?.enabled) || start !== c?.startHour || end !== c?.endHour;

  return (
    <Panel title="NIGHTLY CURFEW" tone="amber" icon={<Moon className="w-4 h-4" />}>
      <div className="flex flex-wrap items-end gap-3 text-xs">
        <label className="flex items-center gap-2 min-h-10 cursor-pointer text-cyber-ink">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-4 h-4 accent-[#3dffa2]" /> Enabled
        </label>
        <label className="block">
          <span className="cp-label block mb-1">Lock from</span>
          <select className="cp-input" value={start} onChange={(e) => setStart(Number(e.target.value))} disabled={!enabled}>
            {HOURS.map((h) => <option key={h} value={h}>{pad(h)}:00</option>)}
          </select>
        </label>
        <label className="block">
          <span className="cp-label block mb-1">Unlock at</span>
          <select className="cp-input" value={end} onChange={(e) => setEnd(Number(e.target.value))} disabled={!enabled}>
            {HOURS.map((h) => <option key={h} value={h}>{pad(h)}:00</option>)}
          </select>
        </label>
        <button
          type="button"
          className="cp-btn"
          data-tone="amber"
          disabled={busy || invalid || !dirty}
          onClick={async () => {
            setBusy(true);
            await setDeviceCurfew(device.id, { enabled, startHour: start, endHour: end });
            setBusy(false);
          }}
        >
          {busy ? 'Saving…' : 'Save schedule'}
        </button>
      </div>
      <p className="text-[11px] text-cyber-mu mt-2">
        {invalid ? 'Start and end hour must differ.' : 'Uses the server clock (timezone of the host). While locked, every DNS query from this device is blocked.'}
      </p>
    </Panel>
  );
};
