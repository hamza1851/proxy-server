import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLIENT_ID_RE, toClientId, clientNameModifier, buildDnsSetup, nextAllowedClients, staleClientNames } from './dnsDevice.js';

test('toClientId makes a DNS-safe label from any name', () => {
  assert.equal(toClientId("Sam's iPhone", []), 'sam-s-iphone');
  assert.equal(toClientId('  Kid -- Tablet!! ', []), 'kid-tablet');
  assert.equal(toClientId('मोबाइल', []), 'device');
  assert.match(toClientId('x'.repeat(80), []), CLIENT_ID_RE);
});

test('toClientId never reuses a taken id', () => {
  assert.equal(toClientId('Phone', ['phone']), 'phone-2');
  assert.equal(toClientId('Phone', ['phone', 'phone-2']), 'phone-3');
});

test('clientNameModifier quotes and escapes for AdGuard $client=', () => {
  assert.equal(clientNameModifier('My Phone'), "'My Phone'");
  assert.equal(clientNameModifier("Sam's iPhone"), "'Sam\\'s iPhone'");
});

test('buildDnsSetup gives Android hostname, DoH URL and a stable iOS profile', () => {
  const a = buildDnsSetup('Kid & Co', 'kid-phone', 'dns.example.com');
  assert.equal(a.androidHostname, 'kid-phone.dns.example.com');
  assert.equal(a.dohUrl, 'https://dns.example.com/dns-query/kid-phone');
  assert.ok(a.iosProfile.includes('<string>https://dns.example.com/dns-query/kid-phone</string>'));
  assert.ok(a.iosProfile.includes('Protected DNS – Kid &amp; Co'), 'device name is XML-escaped');
  assert.equal(buildDnsSetup('Kid & Co', 'kid-phone', 'dns.example.com').iosProfile, a.iosProfile, 'same device -> same profile UUIDs');
  const uuid = (p: string) => p.match(/PayloadUUID<\/key>\s*<string>([^<]+)/)?.[1];
  assert.notEqual(uuid(buildDnsSetup('Other', 'other', 'dns.example.com').iosProfile), uuid(a.iosProfile));
});

test('nextAllowedClients swaps ClientIDs, keeps IPs, never opens or empties the list', () => {
  assert.deepEqual(nextAllowedClients(['10.8.0.0/24', 'test1'], ['kid-phone']), ['10.8.0.0/24', 'kid-phone']);
  assert.equal(nextAllowedClients(['10.8.0.0/24', 'kid-phone'], ['kid-phone']), null, 'unchanged -> no write');
  assert.equal(nextAllowedClients([], ['kid-phone']), null, 'open resolver stays open');
  assert.equal(nextAllowedClients(['old'], []), null, 'would become empty = open to everyone');
});

test('staleClientNames finds clients of deleted no-app devices and leaves everything else alone', () => {
  const clients = [
    { name: 'My Phone', ids: ['my-phone'] },
    { name: 'New Phone', ids: ['new-phone'] },
    { name: 'Laptop', ids: ['10.8.0.4'] },
    { name: 'Mixed', ids: ['old-id', '192.168.1.5'] },
    { name: 'Empty', ids: [] }
  ];
  assert.deepEqual(staleClientNames(clients, ['my-phone', '10.8.0.3']), ['New Phone']);
});
