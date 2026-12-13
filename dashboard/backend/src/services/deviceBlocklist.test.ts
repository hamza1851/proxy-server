import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBlocklist, plainRules } from './deviceBlocklist.js';

test('plainRules keeps plain domain rules and drops everything else', () => {
  const list = ['[Adblock Plus]', '! Title: x', '||croxyproxy.com^', '  ||dns.google.com^\r', '||evil.com^$dnsrewrite=1.2.3.4', '@@||ok.com^', '/regex/', ''].join('\n');
  assert.deepEqual(plainRules(list), ['||croxyproxy.com^', '||dns.google.com^']);
});

test('buildBlocklist scopes adult rules to strict devices and bypass rules to strict or proxy devices', () => {
  const lines = buildBlocklist(['||xvideos.com^'], ['||croxyproxy.com^']).split('\n');
  assert.ok(lines.includes('||xvideos.com^$ctag=user_child'));
  assert.ok(lines.includes('||croxyproxy.com^$ctag=user_child|user_regular'));
  assert.ok(lines.includes('||reddit.com^$ctag=user_child'));
  assert.ok(lines.includes('|search.brave.com^$dnsrewrite=NOERROR;CNAME;forcesafe.search.brave.com,ctag=user_child'), 'Brave is forced safe, not blocked');
  assert.ok(!lines.some((l) => l.startsWith('||search.brave.com^')));
  assert.ok(lines.every((l) => l === '' || l.startsWith('!') || /[$,]ctag=/.test(l)), 'no rule applies to every client');
});
