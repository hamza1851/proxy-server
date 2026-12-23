import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActivitySlots, buildClassifier, SLOT_MS, summarizeActivity } from './deviceActivity.js';

const classify = buildClassifier([
  { id: 'youtube', name: 'YouTube', group_id: 'streaming', rules: ['||youtube.com^', '||youtubei.googleapis.com^'] },
  { id: 'amazon', name: 'Amazon', group_id: 'shopping', rules: ['||amazon.in^', '||amazon-adsystem.com^', '||amazonaws.com^$dnstype=~CNAME'] },
  { id: 'cloudflare', name: 'CloudFlare', group_id: 'cdn', rules: ['||cloudflare.com^'] }
]);

test('classifier names apps from the AdGuard catalog, most specific domain first', () => {
  assert.deepEqual(classify('m.youtube.com'), { name: 'YouTube', kind: 'app', category: 'streaming' });
  assert.deepEqual(classify('youtubei.googleapis.com'), { name: 'YouTube', kind: 'app', category: 'streaming' });
  assert.deepEqual(classify('notyoutube.com'), { name: 'notyoutube.com', kind: 'site', category: 'web' });
});

test('classifier keeps ads and background traffic out of apps', () => {
  assert.equal(classify('fonts.googleapis.com').category, 'system');
  assert.equal(classify('x.amazon-adsystem.com').category, 'ads');
  assert.deepEqual(classify('www.cloudflare.com'), { name: 'cloudflare.com', kind: 'site', category: 'system' });
});

test('unknown hosts group by registrable domain', () => {
  assert.equal(classify('news.bbc.co.uk').name, 'bbc.co.uk');
  assert.equal(classify('a.b.example.com').name, 'example.com');
  assert.equal(classify('localhost').name, 'localhost');
});

test('summary counts only slots inside the range and adds up across views', () => {
  const slots: ActivitySlots = new Map([
    [0, new Map([['old.com', { count: 9, blocked: 0 }]])],
    [SLOT_MS, new Map([['m.youtube.com', { count: 3, blocked: 1 }], ['www.youtube.com', { count: 2, blocked: 0 }]])],
    [SLOT_MS * 2, new Map([['example.com', { count: 4, blocked: 4 }]])]
  ]);
  const s = summarizeActivity(slots, SLOT_MS, classify);
  assert.equal(s.total, 9);
  assert.equal(s.blocked, 5);
  assert.deepEqual(s.timeline.map((t) => t.count), [5, 4]);
  assert.deepEqual(s.categories.map((c) => [c.id, c.count]), [['streaming', 5], ['web', 4]]);
  assert.deepEqual(s.items[0], { name: 'YouTube', kind: 'app', category: 'streaming', count: 5, blocked: 1 });
});

test('summary caps the list per category and kind', () => {
  const slots: ActivitySlots = new Map([[0, new Map(Array.from({ length: 40 }, (_, i) => [`site${i}.com`, { count: i + 1, blocked: 0 }]))]]);
  const s = summarizeActivity(slots, 0, classify);
  assert.equal(s.items.length, 10);
  assert.equal(s.items[0].name, 'site39.com');
  assert.equal(s.categories[0].count, 820);
});
