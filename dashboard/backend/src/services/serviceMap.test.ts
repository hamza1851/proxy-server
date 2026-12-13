import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAdGuardServices } from './serviceMap.js';

const catalog = [
  { id: 'tiktok', group_id: 'social_network' },
  { id: 'steam', group_id: 'gaming' },
  { id: 'roblox', group_id: 'gaming' },
  { id: 'betway', group_id: 'gambling' }
];

test('toAdGuardServices keeps real ids, expands groups, drops ids AdGuard does not know', () => {
  assert.deepEqual(toAdGuardServices(['tiktok', 'gaming', 'gambling', 'adult', 'trackers'], catalog), ['betway', 'roblox', 'steam', 'tiktok']);
});

test('toAdGuardServices dedupes overlap between global and device lists', () => {
  assert.deepEqual(toAdGuardServices(['steam', 'gaming', 'tiktok', 'tiktok'], catalog), ['roblox', 'steam', 'tiktok']);
});
