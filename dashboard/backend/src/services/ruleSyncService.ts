import { AdGuardService } from './adguardService.js';
import { DeviceService } from './deviceService.js';
import { GlobalRuleModel } from '../db/models/GlobalRule.js';
import { isDbConnected } from '../db/connection.js';

/**
 * Everything this panel writes into AdGuard's "custom filtering rules" lives between two marker lines.
 * Rules the operator typed by hand outside the markers are never touched.
 *
 *  - Killswitch  → `/.*\/` (documented AdGuard "block everything" regex rule)
 *  - Opt-in (ENFORCE_RULES=true): global custom domains, per-device custom domains and active curfews.
 *    Per-device rules use `$client=<ip>`, so AdGuard must actually see the device's WireGuard IP.
 */
const BEGIN = '! >>> CYBERPROXY MANAGED BLOCK (generated – edit in the panel, not here)';
const END = '! <<< CYBERPROXY MANAGED BLOCK';
const KS_MARK = '! KILLSWITCH:ON';
const KS_RULE = '/.*/';

const DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/;
const IP_RE = /^(\d{1,3}\.){3}\d{1,3}$/;

export const enforcementEnabled = (): boolean => String(process.env.ENFORCE_RULES || '').toLowerCase() === 'true';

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
      const devices = await DeviceService.getAll();
      for (const d of devices) {
        if (d.bypassed || !IP_RE.test(d.ip)) continue;
        if (d.curfew?.active) lines.push(`${KS_RULE}$client=${d.ip}`);
        for (const dom of d.customRules || []) if (DOMAIN_RE.test(dom)) lines.push(`||${dom}^$client=${d.ip}`);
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

  /** Re-render the managed block, preserving the current killswitch state. No-op unless ENFORCE_RULES=true. */
  public static sync(): Promise<void> {
    if (!enforcementEnabled()) return Promise.resolve();
    return serial(async () => {
      const state = await this.getKillswitchState();
      if (state === null) throw new Error('AdGuard Home is unreachable');
      await this.write(state);
    });
  }

  /** Fire-and-forget variant for request handlers. */
  public static syncSoon(): void {
    this.sync().catch((err) => console.warn('[RuleSync] sync failed:', err instanceof Error ? err.message : err));
  }

  /** Curfew windows open/close with the clock, so re-sync every minute. */
  public static startScheduler(): void {
    if (!enforcementEnabled()) return;
    console.log('[RuleSync] ENFORCE_RULES=true – pushing device/global rules to AdGuard every 60s and on change.');
    this.syncSoon();
    setInterval(() => this.syncSoon(), 60 * 1000).unref();
  }
}
