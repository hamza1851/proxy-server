import { Request, Response } from 'express';
import { AdGuardService, threatShieldOn, trackerFilterOn } from '../services/adguardService.js';
import { DeviceService } from '../services/deviceService.js';
import { GlobalRuleModel } from '../db/models/GlobalRule.js';
import { isDbConnected } from '../db/connection.js';
import { RuleSyncService } from '../services/ruleSyncService.js';
import { toAdGuardServices } from '../services/serviceMap.js';

const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;

export class RulesController {
  public static async getBlockedServices(_req: Request, res: Response): Promise<void> {
    try {
      const { data: services } = await AdGuardService.getPanelServices();
      let customRules: Array<{ domain: string; name?: string; category: string; enabled: boolean }> = [];

      if (isDbConnected()) {
        try {
          const rules = await GlobalRuleModel.find().lean();
          customRules = rules.map((r) => ({
            domain: r.domain,
            name: r.name || r.domain,
            category: r.category || 'Custom Domain',
            enabled: r.enabled
          }));
        } catch {
          // resilient fallback
        }
      }

      res.json({
        services,
        customWebsites: customRules
      });
    } catch {
      res.status(500).json({ error: 'Failed to retrieve blocked services' });
    }
  }

  public static async updateBlockedServices(req: Request, res: Response): Promise<void> {
    try {
      const { services } = req.body;
      if (!Array.isArray(services)) {
        res.status(400).json({ error: 'Services must be an array of service identifiers' });
        return;
      }
      if (!services.every((s: unknown) => typeof s === 'string' && /^[a-z0-9_]{1,40}$/.test(s))) {
        res.status(400).json({ error: 'Invalid service identifier' });
        return;
      }
      const [catalog, parental, safeSearch, safeBrowsing, filters] = await Promise.all([AdGuardService.getServiceCatalog(), AdGuardService.getParental(), AdGuardService.getSafeSearch(), AdGuardService.getSafeBrowsing(), AdGuardService.getFilters()]);
      const adult = services.includes('adult');
      const strict = services.includes('strict');
      const trackers = services.includes('trackers');
      const threats = services.includes('threats');
      const success =
        catalog !== null &&
        parental !== null &&
        safeSearch !== null &&
        safeBrowsing !== null &&
        filters !== null &&
        (await AdGuardService.setBlockedServices(toAdGuardServices(services, catalog))) &&
        (parental === adult || (await AdGuardService.setParental(adult))) &&
        (safeSearch === strict || (await AdGuardService.setSafeSearch(strict))) &&
        (trackerFilterOn(filters) === trackers || (await AdGuardService.setGlobalTrackerBlock(trackers, filters))) &&
        (threatShieldOn(filters, safeBrowsing) === threats || (await AdGuardService.setThreatShield(threats, filters)));
      if (!success) {
        res.status(502).json({ success: false, error: 'AdGuard Home did not accept the update' });
        return;
      }
      RuleSyncService.syncSoon();
      res.json({
        success,
        services,
        message: 'Universal Target matrix updated'
      });
    } catch {
      res.status(500).json({ error: 'Failed to update blocked services' });
    }
  }

  public static async addUniversalWebsite(req: Request, res: Response): Promise<void> {
    try {
      const { domain, name, category = 'Custom Domain' } = req.body;
      const cleanDomain = String(domain || '')
        .trim()
        .toLowerCase()
        .replace(/^[a-z]+:\/\//, '')
        .replace(/^www\./, '')
        .replace(/[/?#:].*$/, '');

      if (!DOMAIN_RE.test(cleanDomain)) {
        res.status(400).json({ error: 'Valid domain name is required (e.g. reddit.com)' });
        return;
      }

      if (!isDbConnected()) {
        // used to answer "success" while silently storing nothing
        res.status(503).json({ error: 'Database unavailable – global custom domains cannot be saved right now' });
        return;
      }

      await GlobalRuleModel.findOneAndUpdate(
        { domain: cleanDomain },
        { domain: cleanDomain, name: String(name || cleanDomain).slice(0, 100), category: String(category).slice(0, 50), enabled: true },
        { upsert: true, new: true }
      );
      RuleSyncService.syncSoon();

      res.json({
        success: true,
        domain: cleanDomain,
        message: `Global block rule applied for: ${cleanDomain}`
      });
    } catch (err) {
      console.error('[RulesController] Error adding universal website:', err);
      res.status(500).json({ error: 'Failed to add universal website' });
    }
  }

  public static async removeUniversalWebsite(req: Request, res: Response): Promise<void> {
    try {
      const { domain } = req.params;
      const cleanDomain = decodeURIComponent(domain).trim().toLowerCase();

      if (isDbConnected()) {
        await GlobalRuleModel.findOneAndDelete({ domain: cleanDomain });
        RuleSyncService.syncSoon();
      }

      res.json({
        success: true,
        domain: cleanDomain,
        message: `Universal rule removed for: ${cleanDomain}`
      });
    } catch {
      res.status(500).json({ error: 'Failed to remove universal website' });
    }
  }

  public static async updateDeviceRules(req: Request, res: Response): Promise<void> {
    try {
      const { blockedServices, customRules } = req.body;
      const deviceId = req.params.id;
      const device = await DeviceService.getById(deviceId);

      if (!device) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }

      const validList = (v: unknown, max: number): v is string[] =>
        Array.isArray(v) && v.length <= max && v.every((x) => typeof x === 'string' && x.length <= 253);
      if ((blockedServices !== undefined && !validList(blockedServices, 50)) || (customRules !== undefined && !validList(customRules, 500))) {
        res.status(400).json({ error: 'blockedServices / customRules must be arrays of strings' });
        return;
      }
      if (Array.isArray(customRules) && !customRules.every((d: string) => DOMAIN_RE.test(d))) {
        res.status(400).json({ error: 'customRules must contain valid domain names' });
        return;
      }

      const updated = await DeviceService.update(deviceId, {
        blockedServices: Array.isArray(blockedServices) ? blockedServices : device.blockedServices,
        customRules: Array.isArray(customRules) ? customRules : device.customRules
      });

      RuleSyncService.syncSoon();
      res.json({
        success: true,
        device: updated,
        message: `Rules updated for ${device.name}`
      });
    } catch {
      res.status(500).json({ error: 'Failed to update device rules' });
    }
  }
}
