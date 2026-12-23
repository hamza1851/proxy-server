import { AdGuardService, threatListOn } from './adguardService.js';
import { DeviceService } from './deviceService.js';
import { GlobalRuleModel } from '../db/models/GlobalRule.js';
import { isDbConnected } from '../db/connection.js';
import { ConfigService } from './configService.js';
import { CLIENT_ID_RE, clientNameModifier, nextAllowedClients, staleClientNames } from './dnsDevice.js';
import { Device } from '../types/index.js';
import { FORCED_SAFE_SEARCH, INSTAGRAM_MEDIA_ALLOW, INSTAGRAM_REELS_BLOCK, needsInstagramMedia, toAdGuardServices } from './serviceMap.js';
import { ADGUARD_FILTER_PATH, ADULT_TAG, ALLOW_THREATS_TAG, blocklistTags, BYPASS_TAG, STRICT_TAG, writeDeviceBlocklist, writeThreatList } from './deviceBlocklist.js';

/**
 * Everything this panel writes into AdGuard's "custom filtering rules" lives between two marker lines.
 * Rules the operator typed by hand outside the markers are never touched.
 *
 *  - Killswitch  → `/.*\/` (documented AdGuard "block everything" regex rule)
 *  - Enforcement (on unless ENFORCE_RULES=false): global custom domains, per-device custom domains and active curfews.
 *    Per-device rules use `$client=<ip>` for WireGuard devices (AdGuard must see the tunnel IP) and
 *    `$client='<name>'` for no-app devices, because `$client=` does not match a raw ClientID, only an IP or a persistent client name.
 */
const BEGIN = '! >>> CYBERPROXY MANAGED BLOCK (generated – edit in the panel, not here)';
const END = '! <<< CYBERPROXY MANAGED BLOCK';
const KS_MARK = '! KILLSWITCH:ON';
const KS_RULE = '/.*/';

const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;
const IP_RE = /^(\d{1,3}\.){3}\d{1,3}$/;
/** Device.ip is a WireGuard IP or, for no-app devices, an AdGuard ClientID. */
const hasClientKey = (d: Device): boolean => (d.kind === 'dns' ? CLIENT_ID_RE : IP_RE).test(d.ip);
const PANEL_TAGS = [ADULT_TAG, STRICT_TAG, BYPASS_TAG, ALLOW_THREATS_TAG];
const clientRef = (d: Device): string => (d.kind === 'dns' ? clientNameModifier(d.name) : d.ip);

// on by default; set ENFORCE_RULES=false to make the panel read-only towards AdGuard
export const enforcementEnabled = (): boolean => String(process.env.ENFORCE_RULES || 'true').toLowerCase() !== 'false';

const stripManaged = (rules: string[]): { outside: string[]; managed: string[] } => {
  const outside: string[] = [];
  const managed: string[] = [];
  let inside = false;
  for (const line of rules) {
    if (line === BEGIN) {
      inside = true;
      continue;
    }
    if (line === END) {
      inside = false;
      continue;
    }
    (inside ? managed : outside).push(line);
  }
  return { outside, managed };
};

let queue: Promise<unknown> = Promise.resolve();
/** Serialise read-modify-write cycles so concurrent requests can't clobber each other. */
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
};

export class RuleSyncService {
  /** true / false, or null when AdGuard can't be reached (state unknown). */
  public static async getKillswitchState(): Promise<boolean | null> {
    const rules = await AdGuardService.getUserRules();
    if (!rules) return null;
    return stripManaged(rules).managed.includes(KS_MARK);
  }

  private static async buildManaged(killswitch: boolean): Promise<string[]> {
    const lines: string[] = [];
    if (killswitch) lines.push(KS_MARK, KS_RULE);

    if (enforcementEnabled()) {
      if (isDbConnected()) {
        try {
          const globals = await GlobalRuleModel.find({ enabled: true }).lean();
          for (const g of globals) if (DOMAIN_RE.test(g.domain)) lines.push(`||${g.domain}^`);
        } catch {
          /* skip global custom domains this cycle */
        }
      }
      const [devices, { data: globalServices }] = await Promise.all([DeviceService.getAll(), AdGuardService.getBlockedServices()]);
      for (const d of devices) {
        if (d.bypassed || !hasClientKey(d)) continue;
        if (d.curfew?.active) lines.push(`${KS_RULE}$client=${clientRef(d)}`);
        for (const dom of d.customRules || []) if (DOMAIN_RE.test(dom)) lines.push(`||${dom}^$client=${clientRef(d)}`);
        if (d.blockedServices.includes('reels')) lines.push(`${INSTAGRAM_REELS_BLOCK}$client=${clientRef(d)}`);
        // an allow rule beats every block, so never while the killswitch or this device's curfew is on
        if (!killswitch && !d.curfew?.active && needsInstagramMedia([...globalServices, ...d.blockedServices])) lines.push(`${INSTAGRAM_MEDIA_ALLOW}$client=${clientRef(d)}`);
      }
    }
    return lines;
  }

  private static async write(killswitch: boolean): Promise<void> {
    const current = await AdGuardService.getUserRules();
    if (!current) throw new Error('AdGuard Home is unreachable');
    const { outside } = stripManaged(current);
    const managed = await this.buildManaged(killswitch);
    const next = managed.length ? [...outside, BEGIN, ...managed, END] : outside;
    if (JSON.stringify(next) === JSON.stringify(current)) return;
    if (!(await AdGuardService.setUserRules(next))) throw new Error('AdGuard Home rejected the rule update');
  }

  /** Engage / release the killswitch. Throws if AdGuard did not confirm – never reports false success. */
  public static setKillswitch(active: boolean): Promise<void> {
    return serial(() => this.write(active));
  }

  /**
   * Mirror every device into AdGuard as a persistent client so per-device service blocks and bypass really apply:
   *  - bypassed  → filtering fully off for that client
   *  - otherwise → global service blocks ∪ the device's own service blocks
   * Clients are matched by IP / ClientID, so a rename in wg-easy updates the existing client instead of duplicating it.
   */
  private static async syncClients(): Promise<void> {
    const [existing, devices, { data: globalServices, live }, catalog, safebrowsing, parental, safeSearch] = await Promise.all([
      AdGuardService.getClients(),
      DeviceService.getAll(),
      AdGuardService.getBlockedServices(),
      AdGuardService.getServiceCatalog(),
      AdGuardService.getSafeBrowsing(),
      AdGuardService.getParental(),
      AdGuardService.getSafeSearch()
    ]);
    if (!existing || !live || !catalog || safebrowsing === null || parental === null || safeSearch === null) {
      console.warn('[RuleSync] skipped device sync: could not read', Object.entries({ clients: existing, blockedServices: live || null, catalog, safebrowsing, parental, safeSearch }).filter(([, v]) => v === null).map(([k]) => k).join(', '));
      return;
    }
    const globalToggles = [...(parental ? ['adult'] : []), ...(safeSearch ? ['strict'] : [])];
    const matched = new Set<string>();
    for (const d of devices) {
      if (!hasClientKey(d)) continue;
      // by id, else by name: AdGuard names are unique, and a device that changed id (WireGuard → no-app) keeps its old client
      const current =
        existing.find((c) => Array.isArray(c.ids) && c.ids.includes(d.ip)) ??
        existing.find((c) => c.name === d.name && !(c.ids || []).some((id: string) => devices.some((o) => o.ip === id)));
      if (current) matched.add(current.name);
      const blocked_services = toAdGuardServices([...globalServices, ...d.blockedServices], catalog);
      const toggles = d.bypassed ? [] : [...globalToggles, ...d.blockedServices];
      const adult = toggles.includes('adult');
      const strict = toggles.includes('strict');
      // neither has an AdGuard service: adult is Parental Control, strict is forced Safe Search, both per-client only with use_global_settings off
      const desired: Record<string, unknown> = d.bypassed
        ? { use_global_settings: false, filtering_enabled: false, parental_enabled: false, safebrowsing_enabled: false, use_global_blocked_services: false, blocked_services: [] }
        : adult || strict || d.allowThreats
          ? { use_global_settings: false, filtering_enabled: true, parental_enabled: adult, safebrowsing_enabled: safebrowsing && !d.allowThreats, safe_search: { ...FORCED_SAFE_SEARCH, enabled: strict }, use_global_blocked_services: false, blocked_services }
          : { use_global_settings: true, filtering_enabled: true, use_global_blocked_services: false, blocked_services };
      // keep tags set by hand in AdGuard; only the blocklist tags are ours
      desired.tags = [...(current?.tags || []).filter((t: string) => !PANEL_TAGS.includes(t)), ...blocklistTags(toggles), ...(d.allowThreats ? [ALLOW_THREATS_TAG] : [])].sort();
      const normalized = current && { ...current, blocked_services: [...(current.blocked_services || [])].sort(), tags: [...(current.tags || [])].sort() };
      const same = normalized && normalized.name === d.name && JSON.stringify(normalized.ids) === JSON.stringify([d.ip]) && Object.entries(desired).every(([k, v]) => JSON.stringify(normalized[k]) === JSON.stringify(v));
      if (same) continue;
      const body = { ...(current || { filtering_enabled: true, parental_enabled: false, safebrowsing_enabled: false, tags: [], upstreams: [] }), name: d.name, ids: [d.ip], ...desired };
      if (!(await AdGuardService.upsertClient(body, current?.name))) console.warn(`[RuleSync] AdGuard rejected client update for ${d.name}`);
    }
    // no no-app device at all more likely means the device store is down than that every one was deleted
    if (!devices.some((d) => d.kind === 'dns')) return;
    const stale = staleClientNames(existing, devices.map((d) => d.ip)).filter((name) => !matched.has(name));
    for (const name of stale) if (!(await AdGuardService.deleteClient(name))) console.warn(`[RuleSync] could not delete stale AdGuard client ${name}`);
  }

  /** Only listed clients may use DoT/DoH: keep AdGuard's allowed ClientIDs equal to the panel's no-app devices. */
  private static async syncAccess(): Promise<void> {
    const [list, devices] = await Promise.all([AdGuardService.getAccessList(), DeviceService.getAll()]);
    if (!list) return;
    const next = nextAllowedClients(list.allowed_clients || [], devices.filter((d) => d.kind === 'dns').map((d) => d.ip));
    if (next && !(await AdGuardService.setAccessList({ ...list, allowed_clients: next }))) console.warn('[RuleSync] AdGuard rejected the access list update');
  }

  /** Keep the generated blocklist files current and AdGuard subscribed to the device one. */
  private static async syncDeviceBlocklist(): Promise<void> {
    const filters = await AdGuardService.getFilters();
    if (!filters) return;
    let changed: boolean;
    try {
      changed = await writeDeviceBlocklist();
      if (threatListOn(filters)) changed = (await writeThreatList()) || changed;
    } catch (err) {
      console.warn('[RuleSync] could not write the blocklists:', err instanceof Error ? err.message : err);
      return;
    }
    if (!filters.some((f) => f.url === ADGUARD_FILTER_PATH)) await AdGuardService.addFilterUrl('CyberProxy device rules', ADGUARD_FILTER_PATH);
    else if (changed && !(await AdGuardService.refreshFilters())) console.warn('[RuleSync] AdGuard did not reload the blocklists');
  }

  /** Point AdGuard's "blocked" answer at the panel so the custom block screen is what users actually see. */
  private static async syncBlockPage(): Promise<void> {
    const enabled = (await ConfigService.getValue('BLOCK_PAGE_ENABLED', 'true')).toLowerCase() !== 'false';
    const ip = await ConfigService.getValue('BLOCK_PAGE_IP', '10.2.0.50');
    const cur = await AdGuardService.getBlockingMode();
    if (!cur) return;
    if (enabled && IP_RE.test(ip)) {
      if (cur.mode !== 'custom_ip' || cur.ipv4 !== ip) await AdGuardService.setBlockingMode('custom_ip', ip);
    } else if (cur.mode === 'custom_ip') {
      await AdGuardService.setBlockingMode('default');
    }
  }

  /** Re-render the managed block, clients, access list and block-page mode. No-op when ENFORCE_RULES=false. */
  public static sync(): Promise<void> {
    if (!enforcementEnabled()) return Promise.resolve();
    return serial(async () => {
      const state = await this.getKillswitchState();
      if (state === null) throw new Error('AdGuard Home is unreachable');
      await this.write(state);
      await this.syncClients();
      await this.syncAccess();
      await this.syncBlockPage();
      await this.syncDeviceBlocklist();
    });
  }

  /** Fire-and-forget variant for request handlers. */
  public static syncSoon(): void {
    this.sync().catch((err) => console.warn('[RuleSync] sync failed:', err instanceof Error ? err.message : err));
  }

  /** Curfew windows open/close with the clock, so re-sync every minute. */
  public static startScheduler(): void {
    if (!enforcementEnabled()) return;
    console.log('[RuleSync] Enforcement on – pushing devices, rules and block-page mode to AdGuard every 60s and on change.');
    this.syncSoon();
    setInterval(() => this.syncSoon(), 60 * 1000).unref();
  }
}
