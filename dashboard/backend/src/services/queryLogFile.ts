import { closeSync, existsSync, fstatSync, openSync, readSync, renameSync, rmSync, statSync, writeSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

/** AdGuard's query log: one JSON row per line, oldest first. `.1` is the previous file after a rotation. */
const LOG_FILE = 'querylog.json';
const CHUNK_BYTES = 1024 * 1024;
const NEWLINE = 10;

interface LogRow {
  time: number;
  client: string;
}

const parseRow = (line: string): LogRow | null => {
  try {
    const { T, CID, IP } = JSON.parse(line);
    // same identity as QueryLogEntry.clientIp: ClientID first, IP only without one
    return { time: Date.parse(T), client: CID || IP };
  } catch {
    return null;
  }
};

/**
 * Rewrites one log file without the rows `drop` selects; returns how many went.
 * AdGuard keeps running: it reopens the file for every append, so replacing it is safe. Reading the last bytes and
 * renaming happen in one synchronous step, so rows appended during the rewrite are carried over.
 */
const rewriteWithout = async (file: string, drop: (row: LogRow) => boolean): Promise<number> => {
  const temp = `${file}.panel-tmp`;
  const source = openSync(file, 'r');
  const target = openSync(temp, 'w', 0o600);
  const chunk = Buffer.alloc(CHUNK_BYTES);
  let pending = Buffer.alloc(0);
  let removed = 0;
  let kept = 0;
  let waits = 0;
  try {
    for (;;) {
      const read = readSync(source, chunk, 0, CHUNK_BYTES, null);
      if (read === 0) {
        if (!pending.length) break;
        // AdGuard is in the middle of writing this row
        if (++waits > 20) throw new Error("AdGuard's log ends in an incomplete row");
        await sleep(50);
        continue;
      }
      pending = Buffer.concat([pending, chunk.subarray(0, read)]);
      const end = pending.lastIndexOf(NEWLINE) + 1;
      const lines = pending.toString('utf8', 0, end).split('\n').slice(0, -1);
      pending = pending.subarray(end);
      const keep = lines.filter((line) => {
        const row = parseRow(line);
        return !row || !drop(row);
      });
      removed += lines.length - keep.length;
      kept += keep.length;
      if (keep.length) writeSync(target, `${keep.join('\n')}\n`);
      await sleep(0); // let other requests run between chunks
    }
    if (removed) {
      if (statSync(file).ino !== fstatSync(source).ino) throw new Error('AdGuard rotated its log during the purge, try again');
      if (kept) renameSync(temp, file);
      else rmSync(file);
    }
    return removed;
  } finally {
    closeSync(source);
    closeSync(target);
    rmSync(temp, { force: true });
  }
};

/** Deletes rows older than `before` (epoch ms), for one client or, without `client`, for all. */
export const removeLogRows = async (dir: string, before: number, client?: string): Promise<number> => {
  if (!existsSync(dir)) throw new Error(`AdGuard's data folder is not mounted at ${dir}`);
  let removed = 0;
  for (const name of [`${LOG_FILE}.1`, LOG_FILE]) {
    const file = path.join(dir, name);
    if (existsSync(file)) removed += await rewriteWithout(file, (row) => row.time < before && (!client || row.client === client));
  }
  return removed;
};

/** Time of the last row AdGuard has saved to disk; 0 when there is none. */
export const newestRowTime = (dir: string): number => {
  const file = path.join(dir, LOG_FILE);
  if (!existsSync(file)) return 0;
  const fd = openSync(file, 'r');
  try {
    const { size } = fstatSync(fd);
    const tail = Buffer.alloc(Math.min(size, CHUNK_BYTES));
    readSync(fd, tail, 0, tail.length, size - tail.length);
    return parseRow(tail.toString('utf8').trimEnd().split('\n').pop() || '')?.time || 0;
  } finally {
    closeSync(fd);
  }
};
