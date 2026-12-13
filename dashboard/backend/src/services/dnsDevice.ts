import { createHash } from 'crypto';

/**
 * No-app ("Private DNS") devices are identified by an AdGuard ClientID instead of a WireGuard IP:
 * Android uses `<clientId>.<dnsDomain>` as its Private DNS hostname (DNS-over-TLS),
 * iPhone gets a profile pointing at `https://<dnsDomain>/dns-query/<clientId>` (DNS-over-HTTPS).
 */

/** AdGuard ClientIDs: lowercase letters, digits and hyphens, 1–63 characters (a single DNS label). */
export const CLIENT_ID_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Turn a device name into a ClientID that is not in `taken` ("Sam's iPhone" -> "sam-s-iphone", then "sam-s-iphone-2"). */
export const toClientId = (name: string, taken: Iterable<string>): string => {
  const used = new Set(taken);
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 55)
    .replace(/-+$/g, '') || 'device';
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
};

/**
 * AdGuard allowed_clients with the ClientID entries replaced by `clientIds`; IP/CIDR entries are kept as they are.
 * Null = leave the list alone: an empty list means "everyone may query" (adding ClientIDs would lock everyone else out),
 * and an empty result would flip AdGuard into that open mode.
 */
export const nextAllowedClients = (current: string[], clientIds: string[]): string[] | null => {
  if (!current.length) return null;
  const next = [...current.filter((c) => !CLIENT_ID_RE.test(c)), ...clientIds];
  if (!next.length || JSON.stringify(next) === JSON.stringify(current)) return null;
  return next;
};

/**
 * AdGuard clients left behind by deleted no-app devices: every id is a ClientID that no panel device uses.
 * ClientIDs belong to the panel (same rule as nextAllowedClients); clients with an IP are never touched.
 */
export const staleClientNames = (clients: Array<{ name: string; ids?: string[] }>, deviceIds: string[]): string[] =>
  clients.filter((c) => c.ids?.length && c.ids.every((id) => CLIENT_ID_RE.test(id) && !deviceIds.includes(id))).map((c) => c.name);

/** AdGuard `$client=` value for a persistent client name: quoted, with backslashes and quotes escaped. */
export const clientNameModifier = (name: string): string => `'${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const xmlEscape = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** Stable UUID derived from a seed, so re-downloading a device's profile replaces it on the iPhone instead of adding a copy. */
const uuidFrom = (seed: string): string => {
  const h = createHash('sha256').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`.toUpperCase();
};

export interface DnsSetup {
  androidHostname: string;
  dohUrl: string;
  iosProfile: string;
}

/** Everything the operator hands to a no-app device. */
export const buildDnsSetup = (deviceName: string, clientId: string, dnsDomain: string): DnsSetup => {
  const dohUrl = `https://${dnsDomain}/dns-query/${clientId}`;
  const id = `${dnsDomain}.${clientId}`;
  const iosProfile = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>
        <key>ServerURL</key>
        <string>${xmlEscape(dohUrl)}</string>
      </dict>
      <key>PayloadDisplayName</key>
      <string>Protected DNS</string>
      <key>PayloadIdentifier</key>
      <string>com.apple.dnsSettings.managed.${xmlEscape(id)}</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${uuidFrom(`${id}:dns`)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
    </dict>
  </array>
  <key>PayloadDisplayName</key>
  <string>${xmlEscape(`Protected DNS – ${deviceName}`)}</string>
  <key>PayloadIdentifier</key>
  <string>${xmlEscape(id)}</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${uuidFrom(`${id}:profile`)}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
  return { androidHostname: `${clientId}.${dnsDomain}`, dohUrl, iosProfile };
};
