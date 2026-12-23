import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADULT_TAG, blocklistTags, buildBlocklist, buildThreatList, BYPASS_TAG, plainRules, STRICT_TAG } from './deviceBlocklist.js';

test('plainRules keeps plain domain rules and drops everything else', () => {
  const list = ['[Adblock Plus]', '! Title: x', '||croxyproxy.com^', '  ||dns.google.com^\r', '||evil.com^$dnsrewrite=1.2.3.4', '@@||ok.com^', '/regex/', ''].join('\n');
  assert.deepEqual(plainRules(list), ['||croxyproxy.com^', '||dns.google.com^']);
});

test('buildBlocklist gives adult, strict and bypass rules separate tags', () => {
  const lines = buildBlocklist(['||xvideos.com^'], ['||croxyproxy.com^']).split('\n');
  assert.ok(lines.includes(`||xvideos.com^$ctag=${ADULT_TAG}`));
  assert.ok(lines.includes(`||croxyproxy.com^$ctag=${BYPASS_TAG}`));
  assert.ok(lines.includes(`||reddit.com^$ctag=${STRICT_TAG}`));
  assert.ok(lines.includes(`|search.brave.com^$dnsrewrite=NOERROR;CNAME;forcesafe.search.brave.com,ctag=${STRICT_TAG}`), 'Brave is forced safe, not blocked');
  assert.ok(!lines.some((l) => l.startsWith('||search.brave.com^')));
  assert.ok(lines.every((l) => l === '' || l.startsWith('!') || /[$,]ctag=/.test(l)), 'no rule applies to every client');
});

test('threat rules cover every client except those allowed through', () => {
  assert.deepEqual(buildThreatList(['||evil.com^']).split('\n').slice(1), ['||evil.com^$ctag=~device_other', '']);
});

test('blocklistTags: adult and strict are independent, strict also closes the bypass routes', () => {
  assert.deepEqual(blocklistTags(['tiktok']), []);
  assert.deepEqual(blocklistTags(['adult']), [ADULT_TAG]);
  assert.deepEqual(blocklistTags(['strict']), [STRICT_TAG, BYPASS_TAG]);
  assert.deepEqual(blocklistTags(['bypass']), [BYPASS_TAG]);
  assert.deepEqual(blocklistTags(['adult', 'strict', 'strict', 'bypass']), [ADULT_TAG, STRICT_TAG, BYPASS_TAG]);
});
