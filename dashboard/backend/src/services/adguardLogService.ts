import { AdGuardService } from './adguardService.js';
import { DeviceService } from './deviceService.js';
import { newestRowTime, removeLogRows } from './queryLogFile.js';

/** AdGuard's work/data folder, mounted into the panel container. */
const DATA_DIR = process.env.ADGUARD_DATA_DIR || '/adguard-data';
const RETRY_MS = 60 * 60 * 1000;

let queue: Promise<unknown> = Promise.resolve();
/** One rewrite of the log at a time. */
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
};

/**
 * Deletes rows from AdGuard's own query log. AdGuard's API can only clear the whole log, so anything narrower edits the log file.
 *
 * AdGuard keeps its newest rows (up to 1000, all devices together) in memory and saves them later. After a device is wiped, its
 * `logsClearedAt` hides those rows in the panel until they reach the file and `finishPending` deletes them.
 */
export class AdGuardLogService {
  /** Every row of every device, plus AdGuard's statistics. */
  public static async clearAll(): Promise<void> {
    if (!(await AdGuardService.clearQueryLog())) throw new Error('AdGuard Home did not clear its query log');
    if (!(await AdGuardService.resetStats())) throw new Error('AdGuard Home cleared its query log but not its statistics');
  }

  public static removeOlderThan(before: number, client?: string): Promise<number> {
    return serial(() => removeLogRows(DATA_DIR, before, client));
  }

  public static async clearDevice(id: string, client: string): Promise<number> {
    const now = Date.now();
    const removed = await this.removeOlderThan(now, client);
    await DeviceService.update(id, { logsClearedAt: new Date(now).toISOString() });
    AdGuardService.clearedAt.set(client, now);
    return removed;
  }

  public static async startScheduler(): Promise<void> {
    const run = (): Promise<void> => this.finishPending().catch((err) => console.warn('[AdGuardLog] Could not finish a purge, retrying in an hour:', err));
    await run();
    setInterval(run, RETRY_MS).unref();
  }

  private static async finishPending(): Promise<void> {
    const pending = (await DeviceService.getAll()).filter((d) => d.logsClearedAt);
    for (const d of pending) AdGuardService.clearedAt.set(d.ip, Date.parse(d.logsClearedAt!));
    for (const d of pending) {
      const clearedAt = Date.parse(d.logsClearedAt!);
      // AdGuard saves its memory in one go, so a newer saved row means the wiped ones are in the file too
      if (newestRowTime(DATA_DIR) <= clearedAt) continue;
      await this.removeOlderThan(clearedAt, d.ip);
      await DeviceService.update(d.id, { logsClearedAt: null });
      AdGuardService.clearedAt.delete(d.ip);
    }
  }
}
