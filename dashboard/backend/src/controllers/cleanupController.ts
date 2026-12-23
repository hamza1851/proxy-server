import { Request, Response } from 'express';
import { CleanupService, PurgeOptions } from '../services/cleanupService.js';
import { DeviceService } from '../services/deviceService.js';

/** Undefined when not given; NaN for anything that is not a number. */
const parseDays = (raw: unknown): number | undefined => (raw === undefined || raw === null || raw === '' ? undefined : Number(raw));

export class CleanupController {
  public static async getStorageStats(_req: Request, res: Response): Promise<void> {
    try {
      const stats = await CleanupService.getStorageStats();
      res.json(stats);
    } catch (err) {
      console.error('[CleanupController] Error getting storage stats:', err);
      res.status(500).json({ error: 'Failed to retrieve storage statistics' });
    }
  }

  public static async purgeGlobal(req: Request, res: Response): Promise<void> {
    const { deviceId, clientIp, olderThanDays } = req.body;
    await CleanupController.purge(res, {
      deviceId: deviceId && deviceId !== 'all' ? String(deviceId) : undefined,
      clientIp: clientIp ? String(clientIp) : undefined,
      olderThanDays: parseDays(olderThanDays)
    });
  }

  public static async purgeDevice(req: Request, res: Response): Promise<void> {
    // a device-level purge drops everything unless a number of days is given
    await CleanupController.purge(res, { deviceId: req.params.id, olderThanDays: parseDays(req.body.olderThanDays) ?? 0 });
  }

  private static async purge(res: Response, options: PurgeOptions): Promise<void> {
    if (options.olderThanDays !== undefined && !(options.olderThanDays >= 0)) {
      res.status(400).json({ error: 'olderThanDays must be 0 or more' });
      return;
    }
    try {
      if (options.deviceId && !(await DeviceService.getById(options.deviceId))) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      res.json(await CleanupService.purgeMonitoringData({ ...options, includeAdGuard: true }));
    } catch (err) {
      console.error('[CleanupController] Purge failed:', err);
      res.status(500).json({ error: `Nothing confirmed as deleted: ${err instanceof Error ? err.message : 'purge failed'}` });
    }
  }
}
