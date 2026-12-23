import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeviceService } from './deviceService.js';

const services = (raw: object): string[] => DeviceService.normalizeDevice({ id: 'x', name: 'X', ip: 'x', ...raw }).blockedServices;

test('a device saved when adult included strict filtering keeps both', () => {
  assert.deepEqual(services({ blockedServices: ['adult', 'tiktok'] }), ['adult', 'tiktok', 'strict']);
  assert.deepEqual(services({ blockedServices: ['tiktok'] }), ['tiktok']);
});

test('once saved with separate toggles, adult alone stays alone', () => {
  assert.deepEqual(services({ blockedServices: ['adult'], strictSeparate: true }), ['adult']);
  assert.deepEqual(services({ blockedServices: ['strict'], strictSeparate: true }), ['strict']);
});
