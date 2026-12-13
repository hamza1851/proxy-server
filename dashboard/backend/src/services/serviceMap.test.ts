import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toAdGuardServices, toPanelServices } from './serviceMap.js';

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

test('toPanelServices collapses fully blocked groups and shows Parental Control as adult', () => {
  assert.deepEqual(toPanelServices(['betway', 'roblox', 'steam', 'tiktok'], catalog, true), ['adult', 'gambling', 'gaming', 'tiktok']);
  assert.deepEqual(toPanelServices(['steam', 'tiktok'], catalog, false), ['steam', 'tiktok'], 'partial group stays as ids');
});

test('toPanelServices round-trips with toAdGuardServices', () => {
  const panel = ['gambling', 'gaming', 'tiktok'];
  assert.deepEqual(toPanelServices(toAdGuardServices(panel, catalog), catalog, false), panel);
});
