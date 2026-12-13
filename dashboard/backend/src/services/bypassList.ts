const LIST_URL = 'https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/doh-vpn-proxy-bypass.txt';
const REFRESH_MS = 12 * 60 * 60 * 1000;

/** Devices with the panel's "bypass" toggle get this AdGuard client tag; the list's rules only match tagged clients. */
export const BYPASS_TAG = 'user_child';

/** Keep only plain `||domain^` rules (third-party input: no modifiers may slip into AdGuard) and scope each to `$ctag`. */
export const tagRules = (text: string, tag: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^\|\|[a-z0-9.-]+\^$/.test(line))
    .map((line) => `${line}$ctag=${tag}`);

let rules: string[] = [];
let fetchedAt = 0;

/** HaGeZi's DNS/VPN/Tor/Proxy bypass list (web proxies like croxyproxy, VPNs, encrypted DNS). Keeps the last good copy if a refresh fails. */
export const getBypassRules = async (): Promise<string[]> => {
  if (Date.now() - fetchedAt < REFRESH_MS) return rules;
  try {
    const res = await fetch(LIST_URL, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rules = tagRules(await res.text(), BYPASS_TAG);
    fetchedAt = Date.now();
  } catch (err) {
    console.warn('[BypassList] refresh failed, keeping last copy:', err instanceof Error ? err.message : err);
  }
  return rules;
};
