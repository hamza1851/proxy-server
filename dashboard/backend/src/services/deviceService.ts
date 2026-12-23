import fs from 'fs';
import { config } from '../config/index.js';
import { Device, CustomSplashConfig } from '../types/index.js';
import { DeviceModel } from '../db/models/Device.js';
import { isDbConnected } from '../db/connection.js';
import { RuleSyncService } from './ruleSyncService.js';
import { AdGuardService } from './adguardService.js';
import { ConfigService } from './configService.js';
import { toClientId } from './dnsDevice.js';

interface WgPeer { id: string; name: string; ip: string; enabled: boolean }

let activeCache: { at: number; ips: Set<string> } = { at: 0, ips: new Set() };

export class DeviceService {
  /** Real device list: WireGuard peers from wg-easy's wg0.json (mounted read-only). */
  private static readWireGuardPeers(): WgPeer[] {
    try {
      const raw = JSON.parse(fs.readFileSync(config.wgConfigPath, 'utf-8'));
      return Object.values<any>(raw.clients || {}).map((c) => ({
        id: String(c.id),
        name: String(c.name || c.id),
        ip: String(c.address || ''),
        enabled: c.enabled !== false
      }));
    } catch {
      return [];
    }
  }

  /** Real WireGuard client file for a peer, built from wg-easy's wg0.json (keys never leave the server except to the logged-in operator). */
  public static async buildWireGuardConfig(id: string): Promise<string | null> {
    try {
      const raw = JSON.parse(fs.readFileSync(config.wgConfigPath, 'utf-8'));
      const c = raw.clients?.[id];
      if (!c || !raw.server?.publicKey) return null;
      const rt = await ConfigService.getRuntimeConfig();
      if (!rt.vpsIp) throw new Error('VPS_PUBLIC_IP is not configured');
      return [
        '[Interface]',
        `PrivateKey = ${c.privateKey}`,
        `Address = ${c.address}/24`,
        `DNS = ${rt.wireguardDns}`,
        '',
        '[Peer]',
        `PublicKey = ${raw.server.publicKey}`,
        ...(c.preSharedKey ? [`PresharedKey = ${c.preSharedKey}`] : []),
        'AllowedIPs = 0.0.0.0/0, ::/0',
        `Endpoint = ${rt.vpsIp}:${rt.wgPort}`,
        'PersistentKeepalive = 25',
        ''
      ].join('\n');
    } catch (err) {
      if (err instanceof Error && err.message.includes('VPS_PUBLIC_IP')) throw err;
      return null;
    }
  }

  public static peerCount(): number {
    return this.readWireGuardPeers().length;
  }

  /** IPs that made a DNS query in the last 5 min (from AdGuard's real query log), cached 10s. */
  private static async getActiveIps(): Promise<Set<string>> {
    if (Date.now() - activeCache.at < 10_000) return activeCache.ips;
    const sample = await AdGuardService.getQueryLogSample(500);
    const since = Date.now() - 5 * 60 * 1000;
    const ips = new Set((sample || []).filter((q) => new Date(q.time).getTime() >= since).map((q) => q.clientIp));
    activeCache = { at: Date.now(), ips };
    return ips;
  }

  public static getAllFromLocal(): Device[] {
    try {
      if (!fs.existsSync(config.dataPath)) {
        return [];
      }
      const data = fs.readFileSync(config.dataPath, 'utf-8');
      const parsed = JSON.parse(data);
      return Array.isArray(parsed) ? parsed.map(this.normalizeDevice) : [];
    } catch (err) {
      console.error('[DeviceService] Failed to read local devices:', err);
      return [];
    }
  }

  public static writeLocalStore(devices: Device[]): void {
    try {
      fs.writeFileSync(config.dataPath, JSON.stringify(devices, null, 2), 'utf-8');
    } catch (err) {
      console.error('[DeviceService] Failed to write local devices:', err);
    }
  }

  public static normalizeDevice(raw: any): Device {
    const blockedServices: string[] = Array.isArray(raw.blockedServices) ? raw.blockedServices : [];
    const strictSeparate = Boolean(raw.strictSeparate);
    // adult used to include strict: keep both on until the operator next changes this device's toggles
    const keepsStrict = !strictSeparate && blockedServices.includes('adult') && !blockedServices.includes('strict');
    const rawCurfew = raw.curfew || {};
    const rawSplash = raw.customSplash || raw.blockPageConfig || {};

    return {
      id: String(raw.id || `dev_${Date.now()}`),
      kind: raw.kind === 'dns' ? 'dns' : 'wireguard',
      name: String(raw.name || 'Unnamed Client'),
      ip: String(raw.ip || ''),
      mac: String(raw.mac || ''),
      os: String(raw.os || (raw.name?.toLowerCase().includes('phone') ? 'ios' : 'device')),
      status: raw.status === 'offline' ? 'offline' : 'online',
      bypassed: Boolean(raw.bypassed),
      blockedServices: keepsStrict ? [...blockedServices, 'strict'] : blockedServices,
      strictSeparate,
      allowThreats: raw.allowThreats === true,
      customRules: Array.isArray(raw.customRules) ? raw.customRules : [],
      customSplash: {
        enabled: rawSplash.enabled !== undefined ? Boolean(rawSplash.enabled) : true,
        title: String(rawSplash.title || rawSplash.heading || 'ACCESS RESTRICTED BY CYBER OPERATOR'),
        badge: String(rawSplash.badge || rawSplash.emoji || '⛔'),
        message: String(rawSplash.message || 'This domain violates proxy policy. Return to authorized terminals.'),
        imageUrl: String(rawSplash.imageUrl || '')
      },
      curfew: {
        enabled: Boolean(rawCurfew.enabled),
        startHour: Number(rawCurfew.startHour ?? 23),
        endHour: Number(rawCurfew.endHour ?? 6),
        active: Boolean(rawCurfew.active),
        manualFreezeUntil: rawCurfew.manualFreezeUntil || rawCurfew.pausedUntil || null
      },
      logsClearedAt: raw.logsClearedAt || null
    };
  }

  /** Stored per-device settings (rules, splash, curfew) keyed by id. */
  private static async getStored(): Promise<Device[]> {
    if (isDbConnected()) {
      try {
        return (await DeviceModel.find().lean()).map(this.normalizeDevice);
      } catch (err) {
        console.warn('[DeviceService] Error querying MongoDB, falling back to local file:', err);
      }
    }
    return this.getAllFromLocal();
  }

  public static async getAll(): Promise<Device[]> {
    const [stored, active] = await Promise.all([this.getStored(), this.getActiveIps()]);
    const peers = this.readWireGuardPeers();
    // WireGuard is the source of truth for which WireGuard devices exist; stored docs only add settings.
    // With no wg0.json available, fall back to whatever the operator has stored. No-app (DNS) devices only exist in the store.
    const wireguard: Device[] = peers.length
      ? peers.map((p) => this.normalizeDevice({ ...(stored.find((d) => d.id === p.id) || {}), id: p.id, name: p.name, ip: p.ip }))
      : stored.filter((d) => d.kind !== 'dns');
    const devices = [...wireguard, ...stored.filter((d) => d.kind === 'dns')];
    devices.forEach((d) => {
      d.status = active.has(d.ip) ? 'online' : 'offline';
    });

    const now = new Date();
    const currentHour = now.getHours();

    return devices.map((d) => {
      let isCurfewActive = false;
      if (d.curfew?.enabled) {
        if (d.curfew.startHour > d.curfew.endHour) {
          isCurfewActive = currentHour >= d.curfew.startHour || currentHour < d.curfew.endHour;
        } else {
          isCurfewActive = currentHour >= d.curfew.startHour && currentHour < d.curfew.endHour;
        }
      }
      if (d.curfew?.manualFreezeUntil) {
        if (new Date(d.curfew.manualFreezeUntil) > now) {
          isCurfewActive = true;
        }
      }

      return {
        ...d,
        curfew: {
          ...d.curfew,
          active: isCurfewActive
        }
      };
    });
  }

  /**
   * Register a no-app device. Its ClientID (derived from the name) is how AdGuard tells it apart.
   * Null when another device already has this name: AdGuard persistent client names must be unique.
   */
  public static async createDnsDevice(name: string): Promise<Device | null> {
    const all = await this.getAll();
    if (all.some((d) => d.name.toLowerCase() === name.toLowerCase())) return null;
    const clientId = toClientId(name, all.map((d) => d.ip));
    const device = this.normalizeDevice({ id: `dns_${clientId}`, kind: 'dns', name, ip: clientId });
    if (isDbConnected()) {
      await DeviceModel.create(device);
    } else {
      this.writeLocalStore([...this.getAllFromLocal(), device]);
    }
    return device;
  }

  /** Drop the stored per-device settings of a removed device. */
  public static async deleteStored(id: string): Promise<void> {
    if (isDbConnected()) {
      try {
        await DeviceModel.deleteOne({ id });
      } catch {
        /* ignore */
      }
    }
    this.writeLocalStore(this.getAllFromLocal().filter((d) => d.id !== id));
  }

  public static async getById(id: string): Promise<Device | undefined> {
    const all = await this.getAll();
    return all.find((d) => d.id === id);
  }

  public static async update(id: string, changes: Partial<Device>): Promise<Device | null> {
    const updates = changes.blockedServices ? { ...changes, strictSeparate: true } : changes;
    if (isDbConnected()) {
      try {
        await DeviceModel.findOneAndUpdate({ id }, { $set: updates }, { upsert: true, new: true });
        return await this.getById(id) || null;
      } catch (err) {
        console.error('[DeviceService] Error updating MongoDB device:', err);
      }
    }

    const localDevices = this.getAllFromLocal();
    let index = localDevices.findIndex((d) => d.id === id);
    if (index === -1) {
      const peer = this.readWireGuardPeers().find((p) => p.id === id);
      if (!peer) return null;
      localDevices.push(this.normalizeDevice({ id: peer.id, name: peer.name, ip: peer.ip }));
      index = localDevices.length - 1;
    }

    localDevices[index] = { ...localDevices[index], ...updates };
    this.writeLocalStore(localDevices);
    return (await this.getById(id)) || null;
  }

  public static async toggleBypass(id: string, bypassed: boolean): Promise<Device | null> {
    const updated = await this.update(id, { bypassed });
    RuleSyncService.syncSoon();
    return updated;
  }

  public static async setAllowThreats(id: string, allowThreats: boolean): Promise<Device | null> {
    if (!(await this.getById(id))) return null;
    const updated = await this.update(id, { allowThreats });
    RuleSyncService.syncSoon();
    return updated;
  }

  public static async freezeDevice(id: string, durationMinutes: number): Promise<Device | null> {
    const freezeUntil = durationMinutes > 0
      ? new Date(Date.now() + durationMinutes * 60 * 1000).toISOString()
      : null;
    const device = await this.getById(id);
    if (!device) return null;

    const updated = await this.update(id, {
      curfew: {
        ...device.curfew,
        manualFreezeUntil: freezeUntil
      }
    });
    RuleSyncService.syncSoon();
    return updated;
  }

  public static async updateSplashConfig(id: string, splash: CustomSplashConfig): Promise<Device | null> {
    return this.update(id, { customSplash: splash });
  }
}
