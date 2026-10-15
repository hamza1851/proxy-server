import { Request, Response } from 'express';
import { SystemService } from '../services/systemService.js';
import { AdGuardService } from '../services/adguardService.js';
import { DeviceService } from '../services/deviceService.js';
import { CleanupService } from '../services/cleanupService.js';
import { RuleSyncService } from '../services/ruleSyncService.js';

export class TelemetryController {
  public static async getTelemetry(_req: Request, res: Response): Promise<void> {
    try {
      const system = SystemService.getMetrics();
      const [{ data: stats, live: statsLive }, devices, { data: blockedServices }, killswitch] = await Promise.all([
        AdGuardService.getStats(),
        DeviceService.getAll(),
        AdGuardService.getBlockedServices(),
        RuleSyncService.getKillswitchState()
      ]);

      const totalQueries = stats.num_dns_queries || 0;
      const blockedQueries = (stats.num_blocked_filtering || 0) + (stats.num_replaced_safebrowsing || 0) + (stats.num_replaced_parental || 0);
      const blockRate = totalQueries > 0 ? Math.round((blockedQueries / totalQueries) * 100) : 0;

      res.json({
        system,
        dns: {
          totalQueries,
          blockedQueries,
          blockRate,
          // AdGuard reports seconds; no invented fallback value
          avgLatencyMs: Math.round((stats.avg_processing_time || 0) * 1000)
        },
        services: blockedServices,
        // derived from AdGuard's own rules, so it survives restarts and can't drift from reality
        emergencyKillswitch: killswitch === true,
        activeDevicesCount: devices.filter((d) => d.status === 'online').length,
        totalDevicesCount: devices.length,
        timestamp: new Date().toISOString(),
        dataSource: statsLive ? 'live' : 'offline',
        adguardIssue: statsLive ? null : AdGuardService.issue
      });
    } catch (err) {
      console.error('[TelemetryController] Error:', err);
      res.status(500).json({ error: 'Internal telemetry error' });
    }
  }

  public static async getQueries(_req: Request, res: Response): Promise<void> {
    try {
      const { data, live } = await AdGuardService.getQueryLog();
      // only real queries go into the retention database – nothing is persisted when AdGuard is down
      if (live) CleanupService.persistQueryEntries(data).catch(() => {});
      res.setHeader('X-Data-Source', live ? 'live' : 'offline');
      res.json(data);
    } catch (err) {
      console.error('[TelemetryController] Error:', err);
      res.status(500).json({ error: 'Failed to fetch query telemetry' });
    }
  }

  public static async toggleKillswitch(req: Request, res: Response): Promise<void> {
    const active = Boolean(req.body?.active);
    try {
      await RuleSyncService.setKillswitch(active);
      res.json({
        success: true,
        emergencyKillswitch: active,
        message: active ? 'EMERGENCY PROTOCOL ENGAGED: ALL DNS QUERIES ARE BEING BLOCKED' : 'NORMALCY RESTORED: FILTRATION SHIELDS ACTIVE'
      });
    } catch (err) {
      // 502: the upstream (AdGuard) did not confirm – the UI must not show the killswitch as engaged
      console.error('[TelemetryController] Killswitch failed:', err);
      res.status(502).json({
        success: false,
        error: `Killswitch not ${active ? 'engaged' : 'released'}: ${err instanceof Error ? err.message : 'AdGuard Home did not respond'}`
      });
    }
  }
}
