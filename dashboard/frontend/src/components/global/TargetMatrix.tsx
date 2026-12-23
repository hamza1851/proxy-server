import React, { useState } from 'react';
import { Plus, Trash2, Globe, Crosshair } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { ServiceMono } from '../common/ServiceMono.js';
import { GLOBAL_SERVICES } from '../../lib/services.js';
import { cn } from '../../lib/utils.js';

const DOMAIN_RE = /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/;

export const normalizeDomain = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[/?#:].*$/, '');

export const TargetMatrix: React.FC = () => {
  const { blockedServices, toggleUniversalService, customWebsites, addUniversalWebsite, removeUniversalWebsite } = useDashboard();

  const [newDomain, setNewDomain] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleAddWebsite = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeDomain(newDomain);
    if (!DOMAIN_RE.test(clean)) {
      setFormError('Enter a valid domain, e.g. reddit.com');
      return;
    }
    if (customWebsites.some((s) => s.domain === clean)) {
      setFormError(`${clean} is already on the global blocklist`);
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      await addUniversalWebsite(clean);
      setNewDomain('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Panel
      title="UNIVERSAL TARGET MATRIX"
      icon={<Crosshair className="w-4 h-4" />}
      actions={<span className="cp-tag" data-tone="red">{blockedServices.length} / {GLOBAL_SERVICES.length} blocked</span>}
      bodyClassName="space-y-4"
    >
      <p className="text-xs text-cyber-mu -mt-1">Global enforcement for every proxy client, unless a device has an explicit carrier bypass.</p>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {GLOBAL_SERVICES.map((srv) => {
          const isBlocked = blockedServices.includes(srv.id);
          return (
            <button
              key={srv.id}
              type="button"
              onClick={() => toggleUniversalService(srv.id)}
              aria-pressed={isBlocked}
              aria-label={`${srv.name}: ${isBlocked ? 'blocked, tap to unrestrict' : 'allowed, tap to restrict'}`}
              className={cn(
                'text-left p-3 rounded-sm border transition-all duration-200 flex flex-col gap-2 min-h-[116px]',
                isBlocked
                  ? 'bg-cyber-red/10 border-cyber-red/60 shadow-[0_0_14px_rgba(255,74,104,0.18)]'
                  : 'bg-cyber-card/60 border-cyber-line hover:border-cyber-cyan/50'
              )}
            >
              <div className="flex items-center justify-between">
                <ServiceMono service={srv} />
                <span className="cp-tag" data-tone={isBlocked ? 'red' : undefined}>
                  {isBlocked ? 'Blocked' : 'Pass'}
                </span>
              </div>
              <div className="min-w-0">
                <div className="font-hud font-bold text-xs text-white truncate">{srv.name}</div>
                <div className="text-[10px] text-cyber-mu">{srv.category}</div>
                {srv.hint && <div className="text-[10px] text-cyber-mu leading-tight mt-1">{srv.hint}</div>}
              </div>
            </button>
          );
        })}
      </div>

      <div className="pt-4 border-t border-cyber-line">
        <div className="flex items-center gap-2 mb-2">
          <Globe className="w-4 h-4 text-cyber-cyan" aria-hidden />
          <h3 className="cp-label !text-cyber-ink">Add arbitrary domain to global blocklist</h3>
        </div>

        <form onSubmit={handleAddWebsite} className="flex flex-col sm:flex-row gap-2" noValidate>
          <div className="flex-1 min-w-0">
            <input
              type="text"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="reddit.com, steamcommunity.com…"
              value={newDomain}
              onChange={(e) => {
                setNewDomain(e.target.value);
                if (formError) setFormError(null);
              }}
              aria-invalid={Boolean(formError)}
              aria-describedby={formError ? 'domain-err' : undefined}
              aria-label="Domain to block globally"
              className="cp-input"
            />
            {formError && (
              <p id="domain-err" role="alert" className="text-[11px] text-cyber-red mt-1.5">
                {formError}
              </p>
            )}
          </div>
          <button type="submit" disabled={submitting || !newDomain.trim()} className="cp-btn" data-tone="red">
            <Plus className="w-3.5 h-3.5" aria-hidden /> Block globally
          </button>
        </form>

        {customWebsites.length > 0 && (
          <div className="mt-3 bg-black/30 rounded-sm p-3 border border-cyber-line">
            <span className="cp-label block mb-2">Active global custom rules ({customWebsites.length})</span>
            <ul className="flex flex-wrap gap-2">
              {customWebsites.map((site) => (
                <li key={site.domain} className="cp-tag !normal-case !tracking-normal !text-xs !py-1" data-tone="red">
                  <span className="cp-led !w-1.5 !h-1.5 animate-led" data-tone="red" aria-hidden />
                  <span className="font-bold break-all">{site.domain}</span>
                  <button
                    type="button"
                    onClick={() => removeUniversalWebsite(site.domain)}
                    className="-m-2 p-2 text-cyber-mu hover:text-white"
                    aria-label={`Remove ${site.domain} from global blocklist`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
};
