import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Modal } from '../common/Modal.js';
import { Device } from '../../types/index.js';
import { cn } from '../../lib/utils.js';

/** Opts one device out of the global malware & phishing protection. Switching it on asks first; switching it off is instant. */
export const AllowThreatsSwitch: React.FC<{ device: Device }> = ({ device }) => {
  const { setAllowThreats, blockedServices } = useDashboard();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const allowed = device.allowThreats;

  const save = async (next: boolean) => {
    setBusy(true);
    await setAllowThreats(device.id, next);
    setBusy(false);
    setConfirming(false);
  };

  return (
    <div className={cn('p-2.5 rounded-sm border flex items-center justify-between gap-3', allowed ? 'bg-cyber-red/10 border-cyber-red/50' : 'bg-black/30 border-cyber-line')}>
      <div className="flex items-center gap-2.5 min-w-0">
        <ShieldAlert className={cn('w-5 h-5 flex-none', allowed ? 'text-cyber-red' : 'text-cyber-mu')} aria-hidden />
        <div className="min-w-0">
          <span id="allow-threats" className={cn('text-xs font-hud font-semibold block', allowed ? 'text-white' : 'text-cyber-mu')}>Allow Threats</span>
          <span className="text-[10px] text-cyber-mu block leading-tight">
            {allowed ? 'Malware and phishing protection is OFF for this device.' : 'Turns off malware and phishing protection for this device.'}
            {!blockedServices.includes('threats') && ' Malware & Phishing is off globally, so no device is protected right now.'}
          </span>
        </div>
      </div>
      <button type="button" role="switch" aria-checked={allowed} aria-labelledby="allow-threats" className="cp-switch flex-none" disabled={busy} onClick={() => (allowed ? void save(false) : setConfirming(true))} />

      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        locked={busy}
        tone="red"
        title="Allow threats on this device?"
        icon={<ShieldAlert className="w-4 h-4" aria-hidden />}
        footer={
          <>
            <button type="button" className="cp-btn" data-tone="ghost" data-autofocus onClick={() => setConfirming(false)} disabled={busy}>Keep protection</button>
            <button type="button" className="cp-btn" data-tone="red" data-variant="solid" onClick={() => void save(true)} disabled={busy}>{busy ? 'Saving…' : 'Allow threats'}</button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-cyber-ink/90 leading-relaxed">
          <p>
            <span className="text-cyber-red font-bold">{device.name}</span> will be able to open sites known for malware, phishing, scams and botnets. Passwords, bank details and files on it could be stolen.
          </p>
          <p>This device&apos;s other restrictions and all other devices stay as they are. Switch Allow Threats off at any time to protect it again.</p>
        </div>
      </Modal>
    </div>
  );
};
