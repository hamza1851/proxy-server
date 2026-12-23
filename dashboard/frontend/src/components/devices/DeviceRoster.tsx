import React, { useState } from 'react';
import { Plus, Trash2, Smartphone, Laptop, Tv, ShieldCheck, ShieldAlert, Moon, Users, ChartColumn } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { StatusBadge } from '../common/StatusBadge.js';
import { Panel } from '../common/Panel.js';
import { Modal } from '../common/Modal.js';
import { ActivityModal } from './ActivityModal.js';
import { Device, DeviceKind } from '../../types/index.js';
import { cn } from '../../lib/utils.js';

const deviceIcon = (os?: string, name?: string) => {
  const text = `${os || ''} ${name || ''}`.toLowerCase();
  if (/(ios|android|phone|iphone)/.test(text)) return <Smartphone className="w-5 h-5 text-cyber-cyan" aria-hidden />;
  if (/(macos|windows|linux|laptop|pc)/.test(text)) return <Laptop className="w-5 h-5 text-cyber-green" aria-hidden />;
  return <Tv className="w-5 h-5 text-cyber-amber" aria-hidden />;
};

/** true only when a *manual* freeze is running (scheduled curfew can't be lifted from here). */
export const hasManualFreeze = (d: Device): boolean => {
  const until = d.curfew?.manualFreezeUntil;
  return Boolean(until && new Date(until).getTime() > Date.now());
};

const AddDeviceModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { addDevice } = useDashboard();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DeviceKind>('dns');
  const [busy, setBusy] = useState(false);
  const valid = /^[\w .'’-]{1,40}$/u.test(name.trim());
  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title="Add device"
      icon={<Plus className="w-4 h-4" aria-hidden />}
      footer={
        <>
          <button type="button" className="cp-btn" data-tone="ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" form="add-device" className="cp-btn" data-tone="cyan" data-variant="solid" disabled={busy || !valid}>{busy ? 'Creating…' : 'Create device'}</button>
        </>
      }
    >
      <form
        id="add-device"
        className="space-y-3 text-xs"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await addDevice(name.trim(), kind);
          setBusy(false);
          if (ok) onClose();
        }}
      >
        <label htmlFor="dev-name" className="cp-label block">Device name</label>
        <input id="dev-name" data-autofocus className="cp-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sam's iPhone" maxLength={40} autoComplete="off" />
        <fieldset className="space-y-1.5">
          <legend className="cp-label mb-1">Connection</legend>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="dev-kind" checked={kind === 'dns'} onChange={() => setKind('dns')} className="mt-0.5" />
            <span><span className="text-white">No app (Private DNS)</span> — Android Private DNS setting or an iPhone profile. Logs and blocks domains; the user can switch it off.</span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="radio" name="dev-kind" checked={kind === 'wireguard'} onChange={() => setKind('wireguard')} className="mt-0.5" />
            <span><span className="text-white">WireGuard app</span> — creates a WireGuard peer with its own keys; all traffic goes through the VPS.</span>
          </label>
        </fieldset>
        <p className="text-cyber-mu">There is no limit on the number of devices. Afterwards open the QR button in the header to onboard it.</p>
      </form>
    </Modal>
  );
};

export const DeviceRoster: React.FC = () => {
  const { devices, selectedDevice, selectDevice, toggleDeviceBypass, freezeDevice, removeDevice } = useDashboard();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Device | null>(null);
  const [viewingActivity, setViewingActivity] = useState<Device | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Panel title="PROVISIONED CLIENT ROSTER" icon={<Users className="w-4 h-4" />} actions={<span className="flex items-center gap-2"><span className="cp-tag" data-tone="cyan">{devices.length} devices</span><button type="button" className="cp-btn" data-tone="cyan" data-size="sm" onClick={() => setAdding(true)}><Plus className="w-3 h-3" aria-hidden /> Add device</button></span>}>
      <p className="text-xs text-cyber-mu mb-3 -mt-1">Select a target to adjust restrictions, curfew freeze or direct carrier bypass.</p>

      {devices.length === 0 ? (
        <p className="text-center py-8 text-cyber-mu text-xs">No devices yet — click “Add device” to create the first one.</p>
      ) : (
        <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {devices.map((device) => {
            const isSelected = selectedDevice?.id === device.id;
            const isBypassed = Boolean(device.bypassed);
            const isCurfewActive = Boolean(device.curfew?.active);
            const manual = hasManualFreeze(device);
            const scheduledOnly = isCurfewActive && !manual;
            const status = device.status || 'online';

            return (
              <li
                key={device.id}
                className={cn(
                  'relative rounded-sm border transition-all duration-200 flex flex-col min-w-0',
                  isSelected ? 'bg-cyber-raise border-cyber-cyan shadow-glow-cyan/30 shadow-[0_0_18px_rgba(77,225,255,0.18)]' : 'bg-cyber-card/60 border-cyber-line hover:border-cyber-cyan/40'
                )}
              >
                <button
                  type="button"
                  onClick={() => selectDevice(device.id)}
                  aria-pressed={isSelected}
                  className="text-left p-3.5 pb-2 flex-1 min-w-0 focus-visible:outline-offset-[-2px]"
                >
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="p-2 rounded-sm bg-black/40 border border-cyber-line flex-none">{deviceIcon(device.os, device.name)}</span>
                      <div className="min-w-0">
                        <h3 className="font-hud font-bold text-[13px] text-white truncate">{device.name || 'Client device'}</h3>
                        <div className="text-[10px] text-cyber-mu truncate">
                          {device.kind === 'dns' ? `Private DNS · ${device.ip}` : `${device.ip || '—'} · ${device.os || 'device'}`}
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={status} label={status.toUpperCase()} />
                  </div>

                  <div className="flex flex-wrap content-start gap-1.5 min-h-10 pr-12">
                    {isBypassed ? (
                      <StatusBadge status="bypassed" />
                    ) : (
                      <span className="cp-tag" data-tone="green">
                        <ShieldCheck className="w-2.5 h-2.5" aria-hidden /> Proxy shielded
                      </span>
                    )}
                    {device.allowThreats && <span className="cp-tag" data-tone="red"><ShieldAlert className="w-2.5 h-2.5" aria-hidden /> Threats allowed</span>}
                    {isCurfewActive && <StatusBadge status="frozen" label={scheduledOnly ? 'SCHEDULED CURFEW' : 'CURFEW LOCKDOWN'} />}
                  </div>
                </button>

                {/* sits over the card, not inside the select button: buttons can't be nested */}
                <button
                  type="button"
                  className="cp-btn !absolute top-[3.25rem] right-3.5"
                  data-tone="cyan"
                  data-size="icon"
                  title="View Internet Activity"
                  aria-label={`View internet activity of ${device.name}`}
                  onClick={() => setViewingActivity(device)}
                >
                  <ChartColumn className="w-4 h-4" aria-hidden />
                </button>

                <div className="grid grid-cols-2 gap-2 p-3.5 pt-2.5 mt-1 border-t border-cyber-line">
                  <button
                    type="button"
                    className="cp-btn"
                    data-tone={isBypassed ? 'red' : 'ghost'}
                    data-size="sm"
                    onClick={() => toggleDeviceBypass(device.id, !isBypassed)}
                    aria-label={`${isBypassed ? 'Re-secure' : 'Bypass proxy for'} ${device.name}`}
                  >
                    {isBypassed ? (
                      <>
                        <ShieldAlert className="w-3 h-3" aria-hidden /> Re-secure
                      </>
                    ) : (
                      'Bypass proxy'
                    )}
                  </button>

                  <button type="button" className="cp-btn col-span-2" data-tone="red" data-size="sm" onClick={() => setRemoving(device)} aria-label={`Remove ${device.name}`}>
                    <Trash2 className="w-3 h-3" aria-hidden /> Remove device
                  </button>

                  <button
                    type="button"
                    className="cp-btn"
                    data-tone={manual ? 'amber' : 'ghost'}
                    data-size="sm"
                    disabled={scheduledOnly}
                    title={scheduledOnly ? 'Locked by the nightly schedule – edit the curfew window to change it' : undefined}
                    onClick={() => freezeDevice(device.id, manual ? 0 : 30)}
                    aria-label={`${manual ? 'Lift freeze on' : 'Freeze 30 minutes:'} ${device.name}`}
                  >
                    <Moon className="w-3 h-3" aria-hidden />
                    {manual ? 'Unfreeze' : scheduledOnly ? 'Scheduled' : 'Freeze 30m'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {viewingActivity && <ActivityModal device={viewingActivity} onClose={() => setViewingActivity(null)} />}
      {adding && <AddDeviceModal onClose={() => setAdding(false)} />}
      {removing && (
        <Modal
          open
          onClose={() => setRemoving(null)}
          locked={busy}
          tone="red"
          title="Remove device"
          icon={<Trash2 className="w-4 h-4" aria-hidden />}
          footer={
            <>
              <button type="button" className="cp-btn" data-tone="ghost" onClick={() => setRemoving(null)} disabled={busy}>Cancel</button>
              <button
                type="button"
                className="cp-btn"
                data-tone="red"
                data-variant="solid"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await removeDevice(removing.id);
                  setBusy(false);
                  setRemoving(null);
                }}
              >
                {busy ? 'Removing…' : 'Remove'}
              </button>
            </>
          }
        >
          <p className="text-xs text-cyber-ink/90">
            Delete <span className="text-cyber-red font-bold">{removing.name}</span> {removing.kind === 'dns' ? 'and revoke its Private DNS access? The device loses internet until its Private DNS is set back to Automatic.' : 'and revoke its WireGuard keys? The device will lose connectivity immediately.'}
          </p>
        </Modal>
      )}
    </Panel>
  );
};
