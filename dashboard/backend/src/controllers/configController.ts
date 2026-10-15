import { Request, Response } from 'express';
import { ConfigService } from '../services/configService.js';
import { AdGuardService } from '../services/adguardService.js';
import { DeviceService } from '../services/deviceService.js';
import { RuleSyncService, enforcementEnabled } from '../services/ruleSyncService.js';
import { wgAdminConfigured } from '../services/wgEasyService.js';
import { isDbConnected } from '../db/connection.js';

export class ConfigController {
  public static async getAll(_req: Request, res: Response): Promise<void> {
    try {
      const [configs, runtime] = await Promise.all([
        ConfigService.getAll(),
        ConfigService.getRuntimeConfig()
      ]);
      res.json({
        configs,
        runtime
      });
    } catch (err: any) {
      console.error('[ConfigController] Error getting configs:', err);
      res.status(500).json({ error: 'Failed to retrieve system configurations' });
    }
  }

  /** Live health of every integration the panel depends on – drives the checklist in the Config tab. */
  public static async getStatus(req: Request, res: Response): Promise<void> {
    const stats = await AdGuardService.getStats();
    const mode = await AdGuardService.getBlockingMode();
    const rt = await ConfigService.getRuntimeConfig();
    res.json({
      adguard: { ok: stats.live, issue: stats.live ? null : AdGuardService.issue },
      wireguard: { ok: DeviceService.peerCount() > 0, peers: DeviceService.peerCount() },
      wgAdmin: { ok: wgAdminConfigured() },
      https: { ok: req.secure },
      database: { ok: isDbConnected() },
      vpsIp: { ok: Boolean(rt.vpsIp), value: rt.vpsIp },
      enforcement: { ok: enforcementEnabled() },
      blockPage: { ok: mode?.mode === 'custom_ip', mode: mode?.mode ?? null, ip: mode?.ipv4 ?? null }
    });
  }

  public static async getRuntime(_req: Request, res: Response): Promise<void> {
    try {
      const runtime = await ConfigService.getRuntimeConfig();
      res.json(runtime);
    } catch {
      res.status(500).json({ error: 'Failed to retrieve runtime configuration' });
    }
  }

  public static async upsert(req: Request, res: Response): Promise<void> {
    try {
      const { key, value, category, description, isSecret } = req.body;
      if (!key) {
        res.status(400).json({ error: 'Configuration key is required' });
        return;
      }

      const item = await ConfigService.upsert(
        key,
        value ?? '',
        category,
        description,
        Boolean(isSecret)
      );

      const runtime = await ConfigService.getRuntimeConfig();
      RuleSyncService.syncSoon();

      res.json({
        success: true,
        item,
        runtime,
        message: `Configuration [${item.key}] applied successfully`
      });
    } catch (err: any) {
      console.error('[ConfigController] Error updating config:', err);
      res.status(500).json({ error: err.message || 'Failed to update configuration' });
    }
  }

  public static async delete(req: Request, res: Response): Promise<void> {
    try {
      const { key } = req.params;
      const success = await ConfigService.delete(key);
      const runtime = await ConfigService.getRuntimeConfig();

      res.json({
        success,
        runtime,
        message: `Configuration [${key}] removed`
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to delete configuration' });
    }
  }
}
