import React, { useEffect, useRef, useState } from 'react';
import { useDashboard } from '../../context/DashboardContext.js';
import { CustomSplashConfig } from '../../types/index.js';
import { SplashDesigner } from './SplashDesigner.js';
import { PhoneMockup } from './PhoneMockup.js';
import { DEFAULT_SPLASH } from './splashDefaults.js';

const same = (a: CustomSplashConfig, b: CustomSplashConfig) =>
  a.enabled === b.enabled && a.title === b.title && a.badge === b.badge && a.message === b.message && a.imageUrl === b.imageUrl;

/**
 * Owns the splash draft so the designer form and the phone preview share it
 * (previously the preview only ever showed the saved config).
 * The draft resets when the selected device changes, and follows server updates only while it has no unsaved edits.
 */
export const SplashStudio: React.FC = () => {
  const { selectedDevice } = useDashboard();
  const server = selectedDevice?.customSplash || DEFAULT_SPLASH;
  const [draft, setDraft] = useState<CustomSplashConfig>(server);
  const baseline = useRef<{ id: string | null; value: CustomSplashConfig }>({ id: selectedDevice?.id ?? null, value: server });

  useEffect(() => {
    const id = selectedDevice?.id ?? null;
    if (baseline.current.id !== id) {
      baseline.current = { id, value: server };
      setDraft(server);
      return;
    }
    // same device: adopt server changes only if the user has no pending edits
    if (!same(baseline.current.value, server)) {
      setDraft((cur) => (same(cur, baseline.current.value) ? server : cur));
      baseline.current = { id, value: server };
    }
  }, [selectedDevice?.id, server.enabled, server.title, server.badge, server.message, server.imageUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !same(draft, server);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 min-w-0">
        <SplashDesigner draft={draft} onChange={setDraft} dirty={dirty} />
      </div>
      <div className="lg:col-span-5 flex justify-center lg:sticky lg:top-24">
        <PhoneMockup splash={draft} />
      </div>
    </div>
  );
};
