import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tagRules } from './bypassList.js';

test('tagRules scopes plain domain rules to a client tag and drops everything else', () => {
  const list = ['[Adblock Plus]', '! Title: x', '||croxyproxy.com^', '  ||dns.google.com^\r', '||evil.com^$dnsrewrite=1.2.3.4', '@@||ok.com^', '/regex/', ''].join('\n');
  assert.deepEqual(tagRules(list, 'user_child'), ['||croxyproxy.com^$ctag=user_child', '||dns.google.com^$ctag=user_child']);
});
