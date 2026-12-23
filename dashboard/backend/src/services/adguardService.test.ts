import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADGUARD_THREAT_PATH } from './deviceBlocklist.js';
import { threatShieldOn } from './adguardService.js';

test('the threat shield counts as on only with Safe Browsing and the threat list both active', () => {
  const list = (enabled: boolean) => [{ name: 'tif', url: ADGUARD_THREAT_PATH, enabled }];
  assert.equal(threatShieldOn(list(true), true), true);
  assert.equal(threatShieldOn(list(true), false), false);
  assert.equal(threatShieldOn(list(false), true), false);
  assert.equal(threatShieldOn([], true), false);
});
