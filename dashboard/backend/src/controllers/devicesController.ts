import { Request, Response } from 'express';
import { DeviceService } from '../services/deviceService.js';
import { AdGuardService } from '../services/adguardService.js';
import { WgEasyService } from '../services/wgEasyService.js';
import { RuleSyncService } from '../services/ruleSyncService.js';

export class DevicesController {
  public static async getAll(_req: Request, res: Response): Promise<void> {
    try {
      const devices = await DeviceService.getAll();
      res.json(devices);
    } catch (err) {
      res.status(500).json({ error: 'Failed to fetch devices' });
    }
  }

  public static async getById(req: Request, res: Response): Promise<void> {
    try {
      const device = await DeviceService.getById(req.params.id);
      if (!device) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      res.json(device);
    } catch {
      res.status(500).json({ error: 'Failed to fetch device' });
    }
  }

  public static async update(req: Request, res: Response): Promise<void> {
    try {
      const updated = await DeviceService.update(req.params.id, req.body);
      if (!updated) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      res.json(updated);
    } catch {
      res.status(500).json({ error: 'Failed to update device' });
    }
  }

  public static async create(req: Request, res: Response): Promise<void> {
    const name = String(req.body?.name ?? '').trim();
    if (!/^[\w .'’-]{1,40}$/u.test(name)) {
      res.status(400).json({ error: 'Name must be 1–40 characters (letters, digits, space, . _ - \')' });
      return;
    }
    try {
      const id = await WgEasyService.createClient(name);
      RuleSyncService.syncSoon();
      res.status(201).json({ success: true, id, message: `Device "${name}" created` });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Could not create device' });
    }
  }

  public static async remove(req: Request, res: Response): Promise<void> {
    try {
      const device = await DeviceService.getById(req.params.id);
      if (!device) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      await WgEasyService.deleteClient(device.id);
      await DeviceService.deleteStored(device.id);
      RuleSyncService.syncSoon();
      res.json({ success: true, message: `Device "${device.name}" removed` });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Could not remove device' });
    }
  }

  public static async getWireGuardConfig(req: Request, res: Response): Promise<void> {
    try {
      const conf = await DeviceService.buildWireGuardConfig(req.params.id);
      if (!conf) {
        res.status(404).json({ error: 'No WireGuard peer with this id found in wg-easy (is ./wireguard-data mounted?)' });
        return;
      }
      res.setHeader('Cache-Control', 'no-store');
      res.json({ config: conf });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Cannot build config' });
    }
  }

  public static async setCurfew(req: Request, res: Response): Promise<void> {
    const { enabled, startHour, endHour } = req.body || {};
    const hourOk = (h: unknown) => Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 23;
    if (typeof enabled !== 'boolean' || !hourOk(startHour) || !hourOk(endHour) || startHour === endHour) {
      res.status(400).json({ error: 'enabled (boolean) and different startHour/endHour (0-23) are required' });
      return;
    }
    try {
      const device = await DeviceService.getById(req.params.id);
      if (!device) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      const updated = await DeviceService.update(device.id, { curfew: { ...device.curfew, enabled, startHour, endHour } });
      RuleSyncService.syncSoon();
      res.json({ success: true, device: updated, message: enabled ? `Curfew ${startHour}:00–${endHour}:00 set for ${device.name}` : `Scheduled curfew disabled for ${device.name}` });
    } catch {
      res.status(500).json({ error: 'Failed to set curfew' });
    }
  }

  public static async toggleBypass(req: Request, res: Response): Promise<void> {
    try {
      const { bypassed } = req.body;
      const updated = await DeviceService.toggleBypass(req.params.id, Boolean(bypassed));
      if (!updated) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      res.json({
        success: true,
        device: updated,
        message: updated.bypassed
          ? `Device [${updated.name}] is now in Carrier Direct Bypass. Zero proxy filtering.`
          : `Device [${updated.name}] is re-secured through Private Proxy Shields.`
      });
    } catch {
      res.status(500).json({ error: 'Failed to toggle bypass' });
    }
  }

  public static async freezeDevice(req: Request, res: Response): Promise<void> {
    try {
      const { durationMinutes = 30 } = req.body;
      const updated = await DeviceService.freezeDevice(req.params.id, Number(durationMinutes));
      if (!updated) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }
      res.json({
        success: true,
        device: updated,
        message: Number(durationMinutes) > 0
          ? `Curfew/Freeze enforced on [${updated.name}] for ${durationMinutes} minutes.`
          : `Curfew/Freeze lifted on [${updated.name}].`
      });
    } catch {
      res.status(500).json({ error: 'Failed to enforce freeze' });
    }
  }

  public static async getDeviceMonitoring(req: Request, res: Response): Promise<void> {
    try {
      const device = await DeviceService.getById(req.params.id);
      if (!device) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }

      // Real numbers from AdGuard's query log for this client's IP over the last 24h.
      const sample = await AdGuardService.getQueryLogSample(2000);
      const base = {
        deviceId: device.id,
        deviceName: device.name,
        bypassed: device.bypassed,
        curfewActive: device.curfew?.active || false
      };

      if (!sample) {
        // AdGuard unreachable: say so instead of inventing traffic
        res.json({ ...base, totalRequests24h: 0, blockedRequests24h: 0, topQueried: [], topBlocked: [], dataSource: 'offline' });
        return;
      }

      const since = Date.now() - 24 * 60 * 60 * 1000;
      const mine = sample.filter((q) => q.clientIp === device.ip && new Date(q.time).getTime() >= since);
      const tally = (rows: typeof mine) => {
        const m = new Map<string, number>();
        for (const r of rows) m.set(r.question, (m.get(r.question) || 0) + 1);
        return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([domain, count]) => ({ domain, count }));
      };

      res.json({
        ...base,
        totalRequests24h: mine.length,
        blockedRequests24h: mine.filter((q) => q.status === 'blocked').length,
        topQueried: tally(mine),
        topBlocked: tally(mine.filter((q) => q.status === 'blocked')),
        dataSource: 'live'
      });
    } catch {
      res.status(500).json({ error: 'Failed to fetch monitoring' });
    }
  }
}
