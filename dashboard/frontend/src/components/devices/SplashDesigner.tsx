import React, { useState } from 'react';
import { Palette, Sparkles, RotateCcw } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { CustomSplashConfig } from '../../types/index.js';
import { DEFAULT_SPLASH, isSafeImageUrl } from './splashDefaults.js';
import { cn } from '../../lib/utils.js';

interface SplashDesignerProps {
  draft: CustomSplashConfig;
  onChange: (next: CustomSplashConfig) => void;
  dirty: boolean;
}

export const SplashDesigner: React.FC<SplashDesignerProps> = ({ draft, onChange, dirty }) => {
  const { selectedDevice, updateDeviceSplash } = useDashboard();
  const [saving, setSaving] = useState(false);

  if (!selectedDevice) return null;

  const urlOk = isSafeImageUrl(draft.imageUrl.trim());
  const set = <K extends keyof CustomSplashConfig>(key: K, value: CustomSplashConfig[K]) => onChange({ ...draft, [key]: value });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlOk) return;
    setSaving(true);
    try {
      await updateDeviceSplash(selectedDevice.id, { ...draft, imageUrl: draft.imageUrl.trim() });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title={`SPLASH DESIGNER // ${selectedDevice.name}`}
      icon={<Palette className="w-4 h-4" />}
      tone="cyan"
      actions={
        <>
          {dirty && <span className="cp-tag" data-tone="amber">Unsaved</span>}
          <button type="button" className="cp-btn" data-tone="ghost" data-size="sm" onClick={() => onChange({ ...DEFAULT_SPLASH })}>
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> Reset
          </button>
        </>
      }
    >
      <form onSubmit={handleSave} className="space-y-4" noValidate>
        <div className="flex items-center justify-between gap-4 p-3 rounded-sm bg-black/30 border border-cyber-line">
          <div className="min-w-0">
            <div id="splash-enabled-label" className="text-xs font-bold text-white">
              Custom splash page
            </div>
            <div className="text-[11px] text-cyber-mu">When off, the browser shows a generic DNS failure instead of your page.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.enabled}
            aria-labelledby="splash-enabled-label"
            data-tone="green"
            className="cp-switch"
            onClick={() => set('enabled', !draft.enabled)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3">
          <div>
            <label htmlFor="splash-badge" className="cp-label block mb-1.5">
              Badge
            </label>
            <input id="splash-badge" type="text" value={draft.badge} onChange={(e) => set('badge', e.target.value)} className="cp-input !text-center !text-xl" maxLength={8} />
          </div>
          <div>
            <label htmlFor="splash-title" className="cp-label block mb-1.5">
              Lockout title
            </label>
            <input id="splash-title" type="text" value={draft.title} onChange={(e) => set('title', e.target.value)} className="cp-input" maxLength={120} />
          </div>
        </div>

        <div>
          <label htmlFor="splash-message" className="cp-label block mb-1.5">
            Enforcement message
          </label>
          <textarea id="splash-message" rows={3} value={draft.message} onChange={(e) => set('message', e.target.value)} className="cp-input" maxLength={500} />
        </div>

        <div>
          <label htmlFor="splash-image" className="cp-label block mb-1.5">
            Optional image URL
          </label>
          <input
            id="splash-image"
            type="url"
            inputMode="url"
            placeholder="https://…/warning.png"
            value={draft.imageUrl}
            onChange={(e) => set('imageUrl', e.target.value)}
            aria-invalid={!urlOk}
            aria-describedby={!urlOk ? 'splash-image-err' : undefined}
            className="cp-input"
          />
          {!urlOk && (
            <p id="splash-image-err" role="alert" className="text-[11px] text-cyber-red mt-1.5">
              Only http(s) image URLs are allowed.
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <span className={cn('text-[11px]', dirty ? 'text-cyber-amber' : 'text-cyber-mu')}>
            {dirty ? 'Edits show in the preview instantly — deploy to push them to the device.' : 'Preview matches what is deployed.'}
          </span>
          <button type="submit" className="cp-btn" data-tone="cyan" data-variant="solid" disabled={saving || !urlOk || !dirty}>
            <Sparkles className="w-4 h-4" aria-hidden /> {saving ? 'Deploying…' : 'Deploy to device'}
          </button>
        </div>
      </form>
    </Panel>
  );
};
