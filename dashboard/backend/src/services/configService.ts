import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/index.js';
import { SystemConfigModel } from '../db/models/SystemConfig.js';
import { isDbConnected } from '../db/connection.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_CONFIG_PATH = path.resolve(__dirname, '../../data/configs.json');

export interface ConfigDTO {
  key: string;
  value: string;
  category: 'Network' | 'WireGuard' | 'DNS' | 'Security' | 'System' | 'General';
  description: string;
  isSecret: boolean;
  isSystem: boolean;
  /** step-by-step help, comes from the registry (not stored) */
  guide?: string;
  updatedAt: Date;
}

const def = (key: string, value: string, category: ConfigDTO['category'], description: string, guide: string): ConfigDTO => ({
  key, value, category, description, guide, isSecret: false, isSystem: true, updatedAt: new Date()
});

/**
 * Every directive here is actually read by the backend. `guide` is shown in the Config tab
 * (step-by-step "where do I get this value").
 */
const DEFAULT_CONFIGS: ConfigDTO[] = [
  def('VPS_PUBLIC_IP', config.vpsPublicIp || '', 'Network',
    'Public IPv4 address or domain of this server. Written into the Endpoint line of every generated WireGuard client config.',
    'Run `curl -4 ifconfig.me` on the server, or copy the public IP from your VPS provider dashboard (Hetzner/DigitalOcean/AWS "Instances" page). Use a domain name only if its DNS A-record points at this server. Also set it in .env as VPS_PUBLIC_IP so wg-easy uses the same value.'),
  def('WG_PORT', String(config.wgPort || 51820), 'WireGuard',
    'UDP port WireGuard listens on. Used in the Endpoint of generated client configs.',
    'Must match WG_PORT in docker-compose.yml (default 51820/udp). Open this UDP port in your VPS firewall / cloud security group, otherwise phones cannot connect.'),
  def('WG_DEFAULT_DNS', '10.2.0.100', 'WireGuard',
    'DNS server written into client configs. Must be AdGuard Home\'s address so every query is filtered.',
    'Keep 10.2.0.100 (the adguardhome container IP in docker-compose.yml) unless you changed the network layout.'),
  def('BLOCK_PAGE_ENABLED', 'true', 'DNS',
    'true = blocked domains resolve to this panel and show your custom block screen. false = blocked domains simply fail to load (NXDOMAIN-style).',
    'Works for plain http:// sites. https:// sites show the browser\'s certificate warning instead of the block screen (no one can serve a valid certificate for domains they do not own) — the site is still blocked.'),
  def('BLOCK_PAGE_IP', '10.2.0.50', 'DNS',
    'IP address AdGuard returns for blocked domains (must serve the block page on port 80).',
    'WireGuard only: keep 10.2.0.50 (the god-panel container). With no-app (Private DNS) devices: set the VPS public IP and have the host web server on port 80 proxy to 127.0.0.1:BLOCK_PAGE_PORT (default 8088), which works for WireGuard devices too.'),
  def('DNS_DOMAIN', '', 'DNS',
    'Hostname of the DNS-over-TLS / DNS-over-HTTPS endpoint used by no-app (Private DNS) devices. Empty = no-app devices are disabled.',
    'e.g. dns.example.com. Needs a certificate for it and *.dns.example.com in AdGuard (DoT on port 853, DoH at /dns-query). Android uses <device>.dns.example.com as its Private DNS hostname.'),
  def('DATA_RETENTION_DAYS', '90', 'System',
    'How long DNS query history is kept. Older records are deleted by the nightly retention job.',
    'Any whole number of days. 90 = 3 months. Lower it to save database space.')
];

export class ConfigService {
  private static readLocal(): ConfigDTO[] {
    try {
      if (!fs.existsSync(LOCAL_CONFIG_PATH)) {
        this.writeLocal(DEFAULT_CONFIGS);
        return DEFAULT_CONFIGS;
      }
      const stored: ConfigDTO[] = JSON.parse(fs.readFileSync(LOCAL_CONFIG_PATH, 'utf-8'));
      const missing = DEFAULT_CONFIGS.filter((d) => !stored.some((c) => c.key === d.key));
      return missing.length ? [...stored, ...missing] : stored;
    } catch {
      return DEFAULT_CONFIGS;
    }
  }

  private static writeLocal(configs: ConfigDTO[]): void {
    try {
      const dir = path.dirname(LOCAL_CONFIG_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(LOCAL_CONFIG_PATH, JSON.stringify(configs, null, 2), 'utf-8');
    } catch (err) {
      console.error('[ConfigService] Error writing local configs:', err);
    }
  }

  public static async seedDefaults(): Promise<void> {
    if (!isDbConnected()) {
      this.readLocal();
      return;
    }

    try {
      for (const item of DEFAULT_CONFIGS) {
        const exists = await SystemConfigModel.findOne({ key: item.key });
        if (!exists) {
          await SystemConfigModel.create(item);
        }
      }
    } catch (err) {
      console.error('[ConfigService] Error seeding default configs into DB:', err);
    }
  }

  private static withGuide(list: ConfigDTO[]): ConfigDTO[] {
    const known = new Map(DEFAULT_CONFIGS.map((d) => [d.key, d]));
    // drop directives from older versions that nothing reads any more (so the UI never lists dummy settings)
    return list
      .filter((c) => !c.isSystem || known.has(c.key))
      .map((c) => ({ ...c, guide: known.get(c.key)?.guide }));
  }

  public static async getValue(key: string, fallback = ''): Promise<string> {
    const found = (await this.getAll()).find((c) => c.key === key);
    return found && found.value.trim() ? found.value.trim() : fallback;
  }

  public static async getAll(): Promise<ConfigDTO[]> {
    return this.withGuide(await this.getAllRaw());
  }

  private static async getAllRaw(): Promise<ConfigDTO[]> {
    if (isDbConnected()) {
      try {
        const docs = await SystemConfigModel.find().sort({ category: 1, key: 1 }).lean();
        if (docs.length > 0) {
          return docs.map((d) => ({
            key: d.key,
            value: d.value,
            category: d.category,
            description: d.description,
            isSecret: d.isSecret,
            isSystem: d.isSystem,
            updatedAt: d.updatedAt
          }));
        }
      } catch (err) {
        console.warn('[ConfigService] DB query failed, using local storage fallback:', err);
      }
    }
    return this.readLocal();
  }

  public static async upsert(
    key: string,
    value: string,
    category: ConfigDTO['category'] = 'General',
    description = '',
    isSecret = false
  ): Promise<ConfigDTO> {
    const cleanKey = key.trim().toUpperCase();

    if (isDbConnected()) {
      try {
        const updated = (await SystemConfigModel.findOneAndUpdate(
          { key: cleanKey },
          {
            $set: {
              value: String(value),
              category,
              description,
              isSecret,
              updatedAt: new Date()
            }
          },
          { upsert: true, new: true }
        ).lean()) as any;

        if (updated) {
          return {
            key: updated.key,
            value: updated.value,
            category: updated.category,
            description: updated.description,
            isSecret: Boolean(updated.isSecret),
            isSystem: Boolean(updated.isSystem),
            updatedAt: updated.updatedAt || new Date()
          };
        }
      } catch (err) {
        console.error('[ConfigService] Error updating DB config:', err);
      }
    }

    const localList = this.readLocal();
    const idx = localList.findIndex((c) => c.key === cleanKey);
    const updatedItem: ConfigDTO = {
      key: cleanKey,
      value: String(value),
      category,
      description: description || (idx >= 0 ? localList[idx].description : 'User custom configuration'),
      isSecret,
      isSystem: idx >= 0 ? localList[idx].isSystem : false,
      updatedAt: new Date()
    };

    if (idx >= 0) {
      localList[idx] = updatedItem;
    } else {
      localList.push(updatedItem);
    }
    this.writeLocal(localList);
    return updatedItem;
  }

  public static async delete(key: string): Promise<boolean> {
    const cleanKey = key.trim().toUpperCase();

    if (isDbConnected()) {
      try {
        const item = await SystemConfigModel.findOne({ key: cleanKey });
        if (item && item.isSystem) {
          throw new Error(`Cannot delete core system configuration: ${cleanKey}`);
        }
        const res = await SystemConfigModel.findOneAndDelete({ key: cleanKey, isSystem: { $ne: true } });
        return Boolean(res);
      } catch (err) {
        console.error('[ConfigService] Error deleting DB config:', err);
        throw err;
      }
    }

    const localList = this.readLocal();
    const target = localList.find((c) => c.key === cleanKey);
    if (target?.isSystem) {
      throw new Error(`Cannot delete core system configuration: ${cleanKey}`);
    }

    const filtered = localList.filter((c) => c.key !== cleanKey);
    this.writeLocal(filtered);
    return true;
  }

  public static async getRuntimeConfig(): Promise<{
    vpsIp: string;
    wgPort: number;
    wireguardDns: string;
  }> {
    const [vpsIp, wgPort, wireguardDns] = await Promise.all([
      this.getValue('VPS_PUBLIC_IP', config.vpsPublicIp || ''),
      this.getValue('WG_PORT', String(config.wgPort || 51820)),
      this.getValue('WG_DEFAULT_DNS', '10.2.0.100')
    ]);
    return { vpsIp, wgPort: Number(wgPort) || 51820, wireguardDns };
  }
}
