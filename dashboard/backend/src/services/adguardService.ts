import { config } from '../config/index.js';
import { QueryLogEntry } from '../types/index.js';

const TIMEOUT_MS = 3000;

export interface Sourced<T> {
  data: T;
  /** false → AdGuard was unreachable and `data` is simulated placeholder content */
  live: boolean;
}

/** AdGuard reasons like FilteredBlackList / FilteredBlockedService / FilteredSafeBrowsing count as blocked. */
const isBlockedReason = (reason?: string): boolean => Boolean(reason && /^Filtered/.test(reason) && reason !== 'FilteredSafeSearch');

export class AdGuardService {
  private static getAuthHeader(): string {
    return 'Basic ' + Buffer.from(`${config.adguardUser}:${config.adguardPass}`).toString('base64');
  }

  private static warnedAuth = false;

  private static async call(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await this.callRaw(path, init);
    if (res.status === 401 && !this.warnedAuth) {
      this.warnedAuth = true;
      console.warn('[AdGuard] 401 Unauthorized – set ADGUARD_USER / ADGUARD_PASS in .env to the credentials from the AdGuard setup wizard. The panel shows DEMO data until this is fixed.');
    }
    return res;
  }

  private static async callRaw(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`${config.adguardHost}${path}`, {
      ...init,
      headers: {
        Authorization: this.getAuthHeader(),
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers || {})
      },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  }

  public static async getStats(): Promise<Sourced<any>> {
    try {
      const res = await this.call('/control/stats');
      if (res.ok) return { data: await res.json(), live: true };
    } catch {
      // fall through to demo data
    }
    return {
      live: false,
      data: {
        num_dns_queries: 14285,
        num_blocked_filtering: 3842,
        num_replaced_safebrowsing: 112,
        num_replaced_parental: 54,
        avg_processing_time: 0.012,
        top_queried_domains: [],
        top_blocked_domains: []
      }
    };
  }

  /** Raw (live) query log, or null when AdGuard can't be reached. */
  private static async fetchLiveQueryLog(limit: number): Promise<QueryLogEntry[] | null> {
    try {
      const res = await this.call(`/control/querylog?limit=${limit}`);
      if (!res.ok) return null;
      const data: any = await res.json();
      if (!Array.isArray(data.data)) return null;
      return data.data.map((item: any, idx: number): QueryLogEntry => {
        const blocked = isBlockedReason(item.reason);
        return {
          // include the timestamp so ids are stable between polls (index-only ids collided across polls and
          // made the retention DB upsert silently drop new rows)
          id: `${item.time || 'na'}|${item.client || ''}|${item.question?.name || ''}|${idx}`,
          time: item.time || new Date().toISOString(),
          clientIp: item.client || 'unknown',
          clientName: item.client_info?.name || item.client || 'Device',
          question: item.question?.name || 'unknown',
          status: blocked ? 'blocked' : 'allowed',
          reason: item.reason || 'Upstream',
          elapsedMs: Math.round((Number(item.elapsedMs) || 0) * 1000) / 1000
        };
      });
    } catch {
      return null;
    }
  }

  public static async getQueryLog(limit = 35): Promise<Sourced<QueryLogEntry[]>> {
    const live = await this.fetchLiveQueryLog(limit);
    if (live) return { data: live, live: true };

    // Demo stream – clearly flagged to the UI, and never persisted.
    const domains = [
      { q: 'api.tiktokv.com', s: 'blocked', r: 'Target: TikTok Rule' },
      { q: 'graph.instagram.com', s: 'blocked', r: 'Target: Instagram Rule' },
      { q: 'api.github.com', s: 'allowed', r: 'Upstream Cloudflare DNS' },
      { q: 'adservice.google.com', s: 'blocked', r: 'Anti-Tracker Defense' },
      { q: 'sentry.io', s: 'allowed', r: 'Encrypted DoH' },
      { q: 'telemetry.apple.com', s: 'blocked', r: 'Telemetry Filter' }
    ];
    const clients = [
      { ip: '10.8.0.2', name: 'Demo phone' },
      { ip: '10.8.0.3', name: 'Demo laptop' },
      { ip: '10.8.0.4', name: 'Demo tablet' }
    ];
    return {
      live: false,
      data: Array.from({ length: 15 }).map((_, i) => {
        const target = domains[i % domains.length];
        const client = clients[i % clients.length];
        return {
          id: `demo-${i + 1}`,
          time: new Date(Date.now() - i * 14000).toISOString(),
          clientIp: client.ip,
          clientName: client.name,
          question: target.q,
          status: target.s as QueryLogEntry['status'],
          reason: target.r,
          elapsedMs: 0.012 + (i % 5) * 0.003
        };
      })
    };
  }

  /** Larger live sample for per-device analytics (null when AdGuard is down). */
  public static async getQueryLogSample(limit = 1000): Promise<QueryLogEntry[] | null> {
    return this.fetchLiveQueryLog(limit);
  }

  public static async getBlockedServices(): Promise<Sourced<string[]>> {
    try {
      const res = await this.call('/control/blocked_services/list');
      if (res.ok) {
        const data: any = await res.json();
        // newer AdGuard returns the array directly, older returns { blocked_services: [] }
        const list = Array.isArray(data) ? data : data?.blocked_services;
        return { data: Array.isArray(list) ? list : [], live: true };
      }
    } catch {
      // fall through
    }
    return { data: [], live: false };
  }

  public static async setBlockedServices(services: string[]): Promise<boolean> {
    try {
      const res = await this.call('/control/blocked_services/update', { method: 'POST', body: JSON.stringify(services) });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Custom filtering rules (the "User rules" box in AdGuard). Null when unreachable. */
  public static async getUserRules(): Promise<string[] | null> {
    try {
      const res = await this.call('/control/filtering/status');
      if (!res.ok) return null;
      const data: any = await res.json();
      return Array.isArray(data.user_rules) ? data.user_rules : [];
    } catch {
      return null;
    }
  }

  public static async setUserRules(rules: string[]): Promise<boolean> {
    try {
      const res = await this.call('/control/filtering/set_rules', { method: 'POST', body: JSON.stringify({ rules }) });
      return res.ok;
    } catch {
      return false;
    }
  }
}
