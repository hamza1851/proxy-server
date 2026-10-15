import React, { useState } from 'react';
import { Plus, X, ShieldAlert, Ban } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { normalizeDomain } from '../global/TargetMatrix.js';

const DOMAIN_RE = /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/;

export const DeviceCustomRules: React.FC = () => {
  const { selectedDevice, updateDeviceRules } = useDashboard();
  const [newDomain, setNewDomain] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!selectedDevice) return null;
  const currentRules = selectedDevice.customRules || [];

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const domain = normalizeDomain(newDomain);
    if (!DOMAIN_RE.test(domain)) {
      setError('Enter a valid domain, e.g. roblox.com');
      return;
    }
    if (currentRules.includes(domain)) {
      setError(`${domain} is already blocked on this device`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await updateDeviceRules(selectedDevice.id, selectedDevice.blockedServices || [], [...currentRules, domain]);
      setNewDomain('');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDomain = async (domain: string) => {
    await updateDeviceRules(selectedDevice.id, selectedDevice.blockedServices || [], currentRules.filter((d) => d !== domain));
  };

  return (
    <Panel title={`CUSTOM BLACKLIST // ${selectedDevice.name}`} icon={<Ban className="w-4 h-4" />} tone="red" bodyClassName="space-y-3">
      <p className="text-xs text-cyber-mu -mt-1">Explicit domains blocked only for this client.</p>

      <form onSubmit={handleAddDomain} className="flex flex-col xs:flex-row gap-2" noValidate>
        <div className="flex-1 min-w-0">
          <input
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="roblox.com, twitch.tv…"
            value={newDomain}
            onChange={(e) => {
              setNewDomain(e.target.value);
              if (error) setError(null);
            }}
            aria-label="Domain to block on this device"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'dev-rule-err' : undefined}
            className="cp-input"
          />
          {error && (
            <p id="dev-rule-err" role="alert" className="text-[11px] text-cyber-red mt-1.5">
              {error}
            </p>
          )}
        </div>
        <button type="submit" className="cp-btn" data-tone="cyan" disabled={busy || !newDomain.trim()}>
          <Plus className="w-3.5 h-3.5" aria-hidden /> Add target
        </button>
      </form>

      {currentRules.length === 0 ? (
        <p className="text-xs text-cyber-mu py-2">No custom domain restrictions configured for this target.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {currentRules.map((domain) => (
            <li key={domain} className="cp-tag !normal-case !tracking-normal !text-xs !py-1" data-tone="red">
              <ShieldAlert className="w-3 h-3" aria-hidden />
              <span className="break-all">{domain}</span>
              <button type="button" onClick={() => handleRemoveDomain(domain)} aria-label={`Remove ${domain}`} className="-m-2 p-2 text-cyber-mu hover:text-white">
                <X className="w-3 h-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};
