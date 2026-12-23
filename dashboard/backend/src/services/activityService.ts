import { AdGuardService } from './adguardService.js';
import { ActivitySlots, ActivitySummary, buildClassifier, SLOT_MS, summarizeActivity } from './deviceActivity.js';
import { QueryLogEntry } from '../types/index.js';

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const PAGE_SIZE = 5000;
const PAGE_TIMEOUT_MS = 20_000;
const REFRESH_MS = 60 * 60 * 1000;

interface ClientActivity {
  slots: ActivitySlots;
  lastSeen: number;
}

/**
 * Per-device lookup counts for the last 7 days, kept in memory and rebuilt from AdGuard's query log after a restart.
 * Reading a full week takes AdGuard about 10 seconds, so later refreshes read only the rows added since the last one.
 */
export class ActivityService {
  private static clients = new Map<string, ClientActivity>();
  private static readUpTo = 0;
  private static refreshing: Promise<boolean> | null = null;

  /** Null when AdGuard can't be reached. */
  public static async getActivity(clientKey: string, since: number): Promise<(ActivitySummary & { lastSeen: string | null }) | null> {
    const [fresh, catalog] = await Promise.all([this.refresh(), AdGuardService.getServiceCatalog()]);
    if (!fresh || !catalog) return null;
    const client = this.clients.get(clientKey);
    return {
      ...summarizeActivity(client?.slots || new Map(), since, buildClassifier(catalog)),
      lastSeen: client ? new Date(client.lastSeen).toISOString() : null
    };
  }

  /** Read the week at boot and keep it warm, so opening the dashboard is quick. */
  public static startScheduler(): void {
    void this.refresh();
    setInterval(() => void this.refresh(), REFRESH_MS).unref();
  }

  /** Forget everything and count again, after rows were deleted from AdGuard's log. */
  public static async rebuild(): Promise<void> {
    await this.refreshing;
    this.clients.clear();
    this.readUpTo = 0;
    void this.refresh();
  }

  /** Concurrent callers share one read, so no row is counted twice. */
  private static refresh(): Promise<boolean> {
    this.refreshing ??= this.readNewRows().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private static async readNewRows(): Promise<boolean> {
    const from = Math.max(this.readUpTo, Date.now() - KEEP_MS);
    const rows: QueryLogEntry[] = [];
    let cursor = '';
    do {
      const page = await AdGuardService.getQueryLogPage(PAGE_SIZE, cursor, PAGE_TIMEOUT_MS);
      // nothing is counted until every page arrived: a half-read range would leave a permanent gap
      if (!page) return false;
      for (const row of page.entries) if (Date.parse(row.time) > from) rows.push(row);
      cursor = page.oldest;
    } while (cursor && Date.parse(cursor) > from);

    for (const row of rows) this.count(row);
    this.dropExpired();
    return true;
  }

  private static count(row: QueryLogEntry): void {
    const time = Date.parse(row.time);
    const client = this.clients.get(row.clientIp) || { slots: new Map(), lastSeen: 0 };
    const start = Math.floor(time / SLOT_MS) * SLOT_MS;
    const slot = client.slots.get(start) || new Map();
    const tally = slot.get(row.question) || { count: 0, blocked: 0 };
    tally.count += 1;
    if (row.status === 'blocked') tally.blocked += 1;
    slot.set(row.question, tally);
    client.slots.set(start, slot);
    client.lastSeen = Math.max(client.lastSeen, time);
    this.clients.set(row.clientIp, client);
    this.readUpTo = Math.max(this.readUpTo, time);
  }

  private static dropExpired(): void {
    const oldest = Date.now() - KEEP_MS - SLOT_MS;
    for (const [key, { slots }] of this.clients) {
      for (const start of slots.keys()) if (start < oldest) slots.delete(start);
      if (!slots.size) this.clients.delete(key);
    }
  }
}
