import { config } from '../config/index.js';
import { QueryLogEntry } from '../types/index.js';
import { ADGUARD_THREAT_PATH, writeThreatList } from './deviceBlocklist.js';
import { CatalogService, FORCED_SAFE_SEARCH, toPanelServices } from './serviceMap.js';

const TIMEOUT_MS = 3000;

/** AdGuard's default ads & trackers list: the global "trackers" toggle switches it. */
const TRACKER_FILTER: ListSource = { name: 'AdGuard DNS filter', url: 'https://adguardteam.github.io/HostlistsRegistry/assets/filter_1.txt' };

/** The global "threats" toggle switches this list together with Safe Browsing. */
const THREAT_FILTER: ListSource = { name: 'CyberProxy threat list', url: ADGUARD_THREAT_PATH };
/** AdGuard reads and compiles a list before it answers; the threat list has close to a million rules. */
const LIST_LOAD_TIMEOUT_MS = 60_000;

interface ListSource {
  name: string;
  url: string;
}

export interface FilterList {
  url: string;
  name: string;
  enabled: boolean;
}

const listOn = (filters: FilterList[], list: ListSource): boolean => filters.some((f) => f.url === list.url && f.enabled);
export const threatListOn = (filters: FilterList[]): boolean => listOn(filters, THREAT_FILTER);
export const trackerFilterOn = (filters: FilterList[]): boolean => listOn(filters, TRACKER_FILTER);
/** On only when both layers are: half a shield must not look like a whole one. */
export const threatShieldOn = (filters: FilterList[], safeBrowsing: boolean): boolean => safeBrowsing && threatListOn(filters);

export interface Sourced<T> {
  data: T;
  /** false → AdGuard was unreachable and `data` is empty */
  live: boolean;
}

/** AdGuard reasons like FilteredBlackList / FilteredBlockedService / FilteredSafeBrowsing count as blocked. */
const isBlockedReason = (reason?: string): boolean => Boolean(reason && /^Filtered/.test(reason) && reason !== 'FilteredSafeSearch');

export type AdGuardIssue = 'unreachable' | 'auth' | 'setup' | null;

export class AdGuardService {
  /** Why the last AdGuard call failed (null = healthy). Surfaced in the UI so the fix is obvious. */
  public static issue: AdGuardIssue = null;
  private static lastSetupTry = 0;
  /** Client → time (ms) its log was wiped; older rows AdGuard still holds in memory are left out of every read. */
  public static clearedAt = new Map<string, number>();

  /**
   * First-run wizard auto-provisioning: before setup AdGuard only listens on :3000 and nothing on :80 works.
   * Completes the wizard with ADGUARD_USER / ADGUARD_PASS so no manual browser step is needed.
   */
  public static async ensureSetup(): Promise<void> {
    if (Date.now() - this.lastSetupTry < 15_000) return;
    this.lastSetupTry = Date.now();
    const setupBase = config.adguardSetupUrl || config.adguardHost.replace(/:\d+$/, '') + (/localhost|127\.0\.0\.1/.test(config.adguardHost) ? ':3001' : ':3000');
    try {
      const probe = await fetch(`${setupBase}/control/install/get_addresses`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!probe.ok) return; // wizard not served -> already configured
      const res = await fetch(`${setupBase}/control/install/configure`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          web: { ip: '0.0.0.0', port: 80 },
          dns: { ip: '0.0.0.0', port: 53 },
          username: config.adguardUser,
          password: config.adguardPass
        }),
        signal: AbortSignal.timeout(10_000)
      });
      console.log(res.ok ? '[AdGuard] First-run setup completed automatically.' : `[AdGuard] Auto-setup failed: HTTP ${res.status} ${await res.text()}`);
    } catch {
      // setup port not reachable: AdGuard container is down or already configured
    }
  }

  private static getAuthHeader(): string {
    return 'Basic ' + Buffer.from(`${config.adguardUser}:${config.adguardPass}`).toString('base64');
  }

  private static warnedAuth = false;

  private static async call(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await this.callRaw(path, init);
    } catch (err) {
      this.issue = 'unreachable';
      this.ensureSetup().catch(() => {});
      throw err;
    }
    this.issue = res.ok ? null : res.status === 401 || res.status === 403 ? 'auth' : 'setup';
    if (res.status === 401 && !this.warnedAuth) {
      this.warnedAuth = true;
      console.warn('[AdGuard] 401 Unauthorized – set ADGUARD_USER / ADGUARD_PASS in .env to the credentials from the AdGuard setup wizard. The panel shows no stats until this is fixed.');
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
      signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS)
    });
  }

  public static async getStats(): Promise<Sourced<any>> {
    try {
      const res = await this.call('/control/stats');
      if (res.ok) return { data: await res.json(), live: true };
    } catch {
      // fall through: unreachable
    }
    return { live: false, data: { num_dns_queries: 0, num_blocked_filtering: 0, num_replaced_safebrowsing: 0, num_replaced_parental: 0, avg_processing_time: 0 } };
  }

  private static async post(path: string): Promise<boolean> {
    try {
      return (await this.call(path, { method: 'POST' })).ok;
    } catch {
      return false;
    }
  }

  /** Deletes the whole query log, saved and in memory. */
  public static clearQueryLog(): Promise<boolean> {
    return this.post('/control/querylog_clear');
  }

  public static resetStats(): Promise<boolean> {
    return this.post('/control/stats_reset');
  }

  /**
   * One page of the live query log, newest first, or null when AdGuard can't be reached.
   * `olderThan` must be the `oldest` value of the previous page (empty on the last one): AdGuard only accepts a timestamp that exists in its log.
   */
  public static async getQueryLogPage(limit: number, olderThan = '', timeoutMs = TIMEOUT_MS): Promise<{ entries: QueryLogEntry[]; oldest: string } | null> {
    try {
      const res = await this.call(`/control/querylog?limit=${limit}&older_than=${encodeURIComponent(olderThan)}`, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) return null;
      const data: any = await res.json();
      if (!Array.isArray(data.data)) return null;
      const rows = data.data.map((item: any, idx: number): QueryLogEntry => {
        const blocked = isBlockedReason(item.reason);
        // DoT/DoH clients all arrive from the rootlesskit gateway IP; their ClientID is what tells them apart
        const client = item.client_id || item.client || '';
        return {
          // include the timestamp so ids are stable between polls (index-only ids collided across polls and
          // made the retention DB upsert silently drop new rows)
          id: `${item.time || 'na'}|${client}|${item.question?.name || ''}|${idx}`,
          time: item.time || new Date().toISOString(),
          clientIp: client || 'unknown',
          clientName: item.client_info?.name || client || 'Device',
          question: item.question?.name || 'unknown',
          status: blocked ? 'blocked' : 'allowed',
          reason: item.reason || 'Upstream',
          elapsedMs: Math.round((Number(item.elapsedMs) || 0) * 1000) / 1000
        };
      });
      const entries = rows.filter((row: QueryLogEntry) => Date.parse(row.time) >= (this.clearedAt.get(row.clientIp) ?? 0));
      return { entries, oldest: rows.length ? data.oldest : '' };
    } catch {
      return null;
    }
  }

  private static async fetchLiveQueryLog(limit: number): Promise<QueryLogEntry[] | null> {
    return (await this.getQueryLogPage(limit))?.entries ?? null;
  }

  public static async getQueryLog(limit = 35): Promise<Sourced<QueryLogEntry[]>> {
    const live = await this.fetchLiveQueryLog(limit);
    if (live) return { data: live, live: true };

    return { data: [], live: false };
  }

  /** Larger live sample for per-device analytics (null when AdGuard is down). */
  public static async getQueryLogSample(limit = 1000): Promise<QueryLogEntry[] | null> {
    return this.fetchLiveQueryLog(limit);
  }

  /** { ids, schedule } – the old GET /list and POST /set were removed in AdGuard Home v1.0 (deprecated since v0.107.37). */
  private static async getBlockedServicesSchedule(): Promise<{ ids?: string[]; schedule?: unknown } | null> {
    try {
      const res = await this.call('/control/blocked_services/get');
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  public static async getBlockedServices(): Promise<Sourced<string[]>> {
    const data = await this.getBlockedServicesSchedule();
    return data ? { data: Array.isArray(data.ids) ? data.ids : [], live: true } : { data: [], live: false };
  }

  public static async setBlockedServices(services: string[]): Promise<boolean> {
    const current = await this.getBlockedServicesSchedule();
    if (!current) return false;
    try {
      // keep the pause schedule set in AdGuard; only the service list is ours
      const res = await this.call('/control/blocked_services/update', { method: 'PUT', body: JSON.stringify({ ...current, ids: services }) });
      return res.ok;
    } catch {
      return false;
    }
  }

  private static catalog: CatalogService[] | null = null;

  /** Every blocked-service AdGuard knows, with its group and domain rules. Cached: the payload carries icons and only changes with AdGuard upgrades. */
  public static async getServiceCatalog(): Promise<CatalogService[] | null> {
    if (this.catalog) return this.catalog;
    try {
      const res = await this.call('/control/blocked_services/all');
      if (!res.ok) return null;
      const data: any = await res.json();
      if (!Array.isArray(data.blocked_services)) return null;
      this.catalog = data.blocked_services.map((s: CatalogService) => ({ id: s.id, group_id: s.group_id, name: s.name, rules: s.rules }));
      return this.catalog;
    } catch {
      return null;
    }
  }

  /** Global Safe Browsing, copied into clients that need their own settings. Null when unreachable. */
  public static async getSafeBrowsing(): Promise<boolean | null> {
    try {
      const res = await this.call('/control/safebrowsing/status');
      if (!res.ok) return null;
      const { enabled }: any = await res.json();
      return Boolean(enabled);
    } catch {
      return null;
    }
  }

  /** Global Parental Control (AdGuard's adult-site list). Null when unreachable. */
  public static async getParental(): Promise<boolean | null> {
    try {
      const res = await this.call('/control/parental/status');
      if (!res.ok) return null;
      const { enabled }: any = await res.json();
      return Boolean(enabled);
    } catch {
      return null;
    }
  }

  /** Global forced Safe Search, the panel's strict toggle. Null when unreachable. */
  public static async getSafeSearch(): Promise<boolean | null> {
    try {
      const res = await this.call('/control/safesearch/status');
      if (!res.ok) return null;
      const { enabled }: any = await res.json();
      return Boolean(enabled);
    } catch {
      return null;
    }
  }

  /** The panel's global adult toggle. */
  public static setParental(on: boolean): Promise<boolean> {
    return this.post(`/control/parental/${on ? 'enable' : 'disable'}`);
  }

  /** The panel's global strict toggle: Safe Search on every engine. */
  public static async setSafeSearch(on: boolean): Promise<boolean> {
    try {
      return (await this.call('/control/safesearch/settings', { method: 'PUT', body: JSON.stringify({ ...FORCED_SAFE_SEARCH, enabled: on }) })).ok;
    } catch {
      return false;
    }
  }

  /** Global blocks as panel toggles (gambling, gaming, adult, strict, trackers, threats…) instead of raw AdGuard ids. */
  public static async getPanelServices(): Promise<Sourced<string[]>> {
    const [{ data, live }, catalog, parental, safeSearch, safeBrowsing, filters] = await Promise.all([this.getBlockedServices(), this.getServiceCatalog(), this.getParental(), this.getSafeSearch(), this.getSafeBrowsing(), this.getFilters()]);
    const switchedOn = [...(parental ? ['adult'] : []), ...(safeSearch ? ['strict'] : []), ...(filters && trackerFilterOn(filters) ? ['trackers'] : []), ...(filters && threatShieldOn(filters, Boolean(safeBrowsing)) ? ['threats'] : [])];
    return { data: toPanelServices(data, catalog || [], switchedOn), live };
  }

  /** The panel's global trackers toggle: AdGuard's ads & trackers list. */
  public static setGlobalTrackerBlock(on: boolean, filters: FilterList[]): Promise<boolean> {
    return this.setList(TRACKER_FILTER, on, filters);
  }

  /** The panel's global threats toggle: AdGuard Safe Browsing plus the threat list. */
  public static async setThreatShield(on: boolean, filters: FilterList[]): Promise<boolean> {
    try {
      if (on) await writeThreatList();
    } catch (err) {
      console.warn('[AdGuard] could not get the threat list:', err instanceof Error ? err.message : err);
      return false;
    }
    return (await this.post(`/control/safebrowsing/${on ? 'enable' : 'disable'}`)) && this.setList(THREAT_FILTER, on, filters);
  }

  /** Enable / disable a blocklist, subscribing to it if needed. */
  private static async setList(list: ListSource, on: boolean, filters: FilterList[]): Promise<boolean> {
    const existing = filters.find((f) => f.url === list.url);
    if (!existing) return on ? this.addFilterUrl(list.name, list.url) : true;
    try {
      const body = { url: existing.url, whitelist: false, data: { name: existing.name, url: existing.url, enabled: on } };
      const res = await this.call('/control/filtering/set_url', { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(LIST_LOAD_TIMEOUT_MS) });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** The blocklists AdGuard is subscribed to. Null when unreachable. */
  public static async getFilters(): Promise<FilterList[] | null> {
    try {
      const res = await this.call('/control/filtering/status');
      if (!res.ok) return null;
      const data: any = await res.json();
      return Array.isArray(data.filters) ? data.filters.map((f: FilterList) => ({ url: f.url, name: f.name, enabled: f.enabled })) : [];
    } catch {
      return null;
    }
  }

  /** Subscribe to a blocklist (URL or a file path AdGuard may read); AdGuard loads it right away. */
  public static async addFilterUrl(name: string, url: string): Promise<boolean> {
    try {
      const res = await this.call('/control/filtering/add_url', { method: 'POST', body: JSON.stringify({ name, url, whitelist: false }), signal: AbortSignal.timeout(LIST_LOAD_TIMEOUT_MS) });
      if (!res.ok) console.warn(`[AdGuard] blocklist ${url} rejected: ${(await res.text()).trim()}`);
      return res.ok;
    } catch {
      return false;
    }
  }

  /** Re-read every blocklist (picks up a rewritten local file). */
  public static async refreshFilters(): Promise<boolean> {
    try {
      // re-downloads every subscribed list: far slower than the usual API call
      const res = await this.call('/control/filtering/refresh', { method: 'POST', body: JSON.stringify({ whitelist: false }), signal: AbortSignal.timeout(120_000) });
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

  /** Persistent AdGuard clients (name + ids). Null when unreachable. */
  public static async getClients(): Promise<any[] | null> {
    try {
      const res = await this.call('/control/clients');
      if (!res.ok) return null;
      const data: any = await res.json();
      return Array.isArray(data.clients) ? data.clients : [];
    } catch {
      return null;
    }
  }

  public static async upsertClient(client: Record<string, unknown>, existingName?: string): Promise<boolean> {
    try {
      const res = existingName
        ? await this.call('/control/clients/update', { method: 'POST', body: JSON.stringify({ name: existingName, data: client }) })
        : await this.call('/control/clients/add', { method: 'POST', body: JSON.stringify(client) });
      if (!res.ok) console.warn(`[AdGuard] client ${client.name} rejected: ${(await res.text()).trim()}`);
      return res.ok;
    } catch {
      return false;
    }
  }

  public static async deleteClient(name: string): Promise<boolean> {
    try {
      const res = await this.call('/control/clients/delete', { method: 'POST', body: JSON.stringify({ name }) });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** AdGuard access list (who may query at all). Null when unreachable. */
  public static async getAccessList(): Promise<{ allowed_clients: string[]; disallowed_clients: string[]; blocked_hosts: string[] } | null> {
    try {
      const res = await this.call('/control/access/list');
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  public static async setAccessList(list: { allowed_clients: string[]; disallowed_clients: string[]; blocked_hosts: string[] }): Promise<boolean> {
    try {
      const res = await this.call('/control/access/set', { method: 'POST', body: JSON.stringify(list) });
      return res.ok;
    } catch {
      return false;
    }
  }

  /** How AdGuard answers blocked queries: 'custom_ip' + our IP = visitors land on the block page. */
  public static async getBlockingMode(): Promise<{ mode: string; ipv4: string } | null> {
    try {
      const res = await this.call('/control/dns_info');
      if (!res.ok) return null;
      const d: any = await res.json();
      return { mode: d.blocking_mode, ipv4: d.blocking_ipv4 || '' };
    } catch {
      return null;
    }
  }

  public static async setBlockingMode(mode: 'default' | 'custom_ip', ipv4 = ''): Promise<boolean> {
    try {
      const body = mode === 'custom_ip' ? { blocking_mode: mode, blocking_ipv4: ipv4, blocking_ipv6: '::' } : { blocking_mode: mode };
      const res = await this.call('/control/dns_config', { method: 'POST', body: JSON.stringify(body) });
      return res.ok;
    } catch {
      return false;
    }
  }
}
