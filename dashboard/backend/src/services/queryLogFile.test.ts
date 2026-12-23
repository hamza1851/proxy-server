import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { newestRowTime, removeLogRows } from './queryLogFile.js';

const at = (min: number): string => `2026-12-23T10:${String(min).padStart(2, '0')}:00.123456789Z`;
const row = (min: number, ip: string, cid?: string): string => JSON.stringify({ T: at(min), QH: 'example.com', ...(cid && { CID: cid }), IP: ip });
const logDir = (files: Record<string, string[]>): string => {
  const dir = mkdtempSync(path.join(tmpdir(), 'querylog-'));
  for (const [name, rows] of Object.entries(files)) writeFileSync(path.join(dir, name), rows.map((r) => `${r}\n`).join(''));
  return dir;
};
const lines = (dir: string, file = 'querylog.json'): string[] => readFileSync(path.join(dir, file), 'utf8').trimEnd().split('\n');

test('removes one client from the current and the rotated file and leaves others byte for byte', async () => {
  const other = row(2, '10.2.0.1', 'my-phone');
  const dir = logDir({ 'querylog.json.1': [row(0, '10.2.0.1', 'kaleem'), other], 'querylog.json': [other, row(3, '10.2.0.1', 'kaleem'), 'not json'] });
  assert.equal(await removeLogRows(dir, Date.parse(at(50)), 'kaleem'), 2);
  assert.deepEqual(lines(dir, 'querylog.json.1'), [other]);
  assert.deepEqual(lines(dir), [other, 'not json']);
  assert.equal(statSync(path.join(dir, 'querylog.json')).mode & 0o777, 0o600);
  assert.equal(readdirSync(dir).length, 2);
});

test('a WireGuard IP matches only rows without a ClientID', async () => {
  const dir = logDir({ 'querylog.json': [row(1, '10.8.0.2'), row(2, '10.8.0.2', 'my-phone')] });
  assert.equal(await removeLogRows(dir, Date.parse(at(50)), '10.8.0.2'), 1);
  assert.equal(lines(dir).length, 1);
});

test('the cutoff keeps newer rows, for one client or for all', async () => {
  const dir = logDir({ 'querylog.json': [row(1, '1.1.1.1', 'a'), row(2, '1.1.1.1', 'b'), row(3, '1.1.1.1', 'a')] });
  assert.equal(await removeLogRows(dir, Date.parse(at(3)), 'a'), 1);
  assert.equal(await removeLogRows(dir, Date.parse(at(3))), 1);
  assert.deepEqual(lines(dir), [row(3, '1.1.1.1', 'a')]);
});

test('rows AdGuard appends during the rewrite are kept', async () => {
  const dir = logDir({ 'querylog.json': Array.from({ length: 30_000 }, (_, i) => row(i % 60, '1.1.1.1', i % 2 ? 'a' : 'b')) });
  const late = row(59, '1.1.1.1', 'late');
  const removing = removeLogRows(dir, Date.parse(at(59)) + 60_000, 'a');
  setImmediate(() => appendFileSync(path.join(dir, 'querylog.json'), `${late}\n`));
  assert.equal(await removing, 15_000);
  assert.equal(lines(dir).at(-1), late);
  assert.equal(lines(dir).length, 15_001);
});

test('a log left empty is deleted, and a missing folder is an error', async () => {
  const dir = logDir({ 'querylog.json': [row(1, '1.1.1.1', 'a')] });
  assert.equal(newestRowTime(dir), Date.parse(at(1)));
  assert.equal(await removeLogRows(dir, Date.parse(at(50)), 'a'), 1);
  assert.equal(existsSync(path.join(dir, 'querylog.json')), false);
  assert.equal(newestRowTime(dir), 0);
  await assert.rejects(removeLogRows(path.join(dir, 'nope'), Date.now()), /not mounted/);
});
