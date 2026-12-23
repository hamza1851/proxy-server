import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useDashboard } from '../../context/DashboardContext.js';
import { Panel } from '../common/Panel.js';
import { ServiceMono } from '../common/ServiceMono.js';
import { AllowThreatsSwitch } from './AllowThreatsSwitch.js';
import { DEVICE_SERVICES } from '../../lib/services.js';
import { cn } from '../../lib/utils.js';

export const DeviceServiceMatrix: React.FC = () => {
  const { selectedDevice, toggleDeviceService, blockedServices } = useDashboard();

  if (!selectedDevice) return null;
  const currentBlocked = selectedDevice.blockedServices || [];

  return (
    <Panel title={`RESTRICTION MATRIX // ${selectedDevice.name}`} icon={<SlidersHorizontal className="w-4 h-4" />} bodyClassName="space-y-3">
      <p className="text-xs text-cyber-mu -mt-1">Applied only to this device, on top of the global rules.</p>
      <ul className="grid grid-cols-1 xs:grid-cols-2 gap-2.5">
        {DEVICE_SERVICES.map((srv) => {
          const isBlocked = currentBlocked.includes(srv.id);
          const global = blockedServices.includes(srv.id);
          const labelId = `dev-srv-${srv.id}`;
          return (
            <li
              key={srv.id}
              className={cn(
                'p-2.5 rounded-sm border transition-colors flex items-center justify-between gap-2',
                isBlocked ? 'bg-cyber-red/10 border-cyber-red/50' : 'bg-black/30 border-cyber-line'
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ServiceMono service={srv} className="!w-8 !h-8 !text-[10px]" />
                <div className="min-w-0">
                  <span id={labelId} className={cn('text-xs font-hud font-semibold block truncate', isBlocked ? 'text-white' : 'text-cyber-mu')}>
                    {srv.shortName}
                  </span>
                  {srv.hint && <span className="text-[9px] text-cyber-mu block leading-tight">{srv.hint}</span>}
                  {global && <span className="text-[9px] text-cyber-amber tracking-wider uppercase">also blocked globally</span>}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isBlocked}
                aria-labelledby={labelId}
                className="cp-switch"
                onClick={() => toggleDeviceService(selectedDevice.id, srv.id)}
              />
            </li>
          );
        })}
      </ul>
      <AllowThreatsSwitch key={selectedDevice.id} device={selectedDevice} />
    </Panel>
  );
};
