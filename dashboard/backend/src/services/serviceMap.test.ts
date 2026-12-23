import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INSTAGRAM_MEDIA_ALLOW, INSTAGRAM_REELS_BLOCK, needsInstagramMedia, toAdGuardServices, toPanelServices } from './serviceMap.js';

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
  assert.deepEqual(toPanelServices(['betway', 'roblox', 'steam', 'tiktok'], catalog, ['adult']), ['adult', 'gambling', 'gaming', 'tiktok']);
  assert.deepEqual(toPanelServices(['steam', 'tiktok'], catalog, []), ['steam', 'tiktok'], 'partial group stays as ids');
});

test('toPanelServices round-trips with toAdGuardServices', () => {
  const panel = ['gambling', 'gaming', 'tiktok'];
  assert.deepEqual(toPanelServices(toAdGuardServices(panel, catalog), catalog, []), panel);
});

test('Instagram media is allowed only where Meta is blocked and Instagram is not', () => {
  assert.equal(needsInstagramMedia(['facebook', 'tiktok']), true);
  assert.equal(needsInstagramMedia(['facebook', 'instagram']), false);
  assert.equal(needsInstagramMedia(['tiktok']), false);
  assert.equal(needsInstagramMedia(['facebook', 'reels']), false);
  const re = new RegExp(INSTAGRAM_MEDIA_ALLOW.slice(3, -1));
  assert.ok(re.test('instagram.fblr20-3.fna.fbcdn.net'));
  assert.ok(!re.test('scontent.xx.fbcdn.net') && !re.test('instagram.fbcdn.net.evil.com'));
});

test('the reels block covers Instagram media hosts and nothing chat or the interface needs', () => {
  const re = new RegExp(INSTAGRAM_REELS_BLOCK.slice(1, -1));
  for (const h of ['instagram.fblr20-3.fna.fbcdn.net', 'z-p42-instagram.fblr20-3.fna.fbcdn.net', 'scontent.cdninstagram.com', 'scontent-bom1-2.cdninstagram.com', 'scontent-fallback.cdninstagram.com']) assert.ok(re.test(h), h);
  for (const h of ['gateway.instagram.com', 'i.instagram.com', 'graph.instagram.com', 'www.instagram.com', 'static.cdninstagram.com', 'scontent.xx.fbcdn.net', 'edge-stun.facebook.com', 'mmg.whatsapp.net']) assert.ok(!re.test(h), h);
});
