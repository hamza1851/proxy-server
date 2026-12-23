export interface ServiceDef {
  id: string;
  name: string;
  shortName: string;
  category: string;
  /** 3-letter monogram shown on the tile */
  mono: string;
  tone: 'green' | 'cyan' | 'red' | 'amber';
  /** What the toggle blocks on a device, when the name alone undersells it */
  hint?: string;
  /** No global AdGuard equivalent: shown only in a device's restriction matrix */
  deviceOnly?: boolean;
  /** No per-device AdGuard equivalent: shown only in the global matrix */
  globalOnly?: boolean;
}

/** Single source of truth for AdGuard blocked-service ids used across the UI + CLI. */
export const SERVICES: ServiceDef[] = [
  { id: 'tiktok', name: 'TikTok', shortName: 'TikTok', category: 'Distraction', mono: 'TKT', tone: 'red' },
  { id: 'instagram', name: 'Instagram', shortName: 'Instagram', category: 'Social Feed', mono: 'IGM', tone: 'red' },
  { id: 'reels', name: 'Instagram Reels', shortName: 'Insta Reels', category: 'Short Video', mono: 'RLS', tone: 'red', deviceOnly: true, hint: 'Also stops post photos, stories, and photos & videos in chats' },
  { id: 'youtube', name: 'YouTube Shorts', shortName: 'YouTube', category: 'Video Stream', mono: 'YTS', tone: 'red' },
  { id: 'facebook', name: 'Facebook & Meta', shortName: 'Meta', category: 'Social Network', mono: 'FBK', tone: 'cyan' },
  { id: 'adult', name: 'Adult & NSFW', shortName: 'Adult', category: 'Safety Protocol', mono: '18+', tone: 'red', hint: 'Blocks adult websites' },
  { id: 'strict', name: 'Strict Filtering', shortName: 'Strict Filtering', category: 'Search Safety', mono: 'STR', tone: 'red', hint: 'Forces safe search; blocks unsafe search engines, Reddit, X, web proxies & VPNs' },
  { id: 'gambling', name: 'Gambling & Bets', shortName: 'Gambling', category: 'Financial Risk', mono: 'BET', tone: 'amber' },
  { id: 'gaming', name: 'Online Gaming', shortName: 'Gaming', category: 'Bandwidth Drain', mono: 'GME', tone: 'cyan' },
  { id: 'trackers', name: 'Telemetry & Ads', shortName: 'Trackers', category: 'Privacy Shields', mono: 'TRK', tone: 'green', globalOnly: true },
  { id: 'threats', name: 'Malware & Phishing', shortName: 'Threats', category: 'Threat Shield', mono: 'MAL', tone: 'green', globalOnly: true, hint: 'Blocks known malware, phishing, scam and botnet sites' },
  { id: 'bypass', name: 'Web Proxies, VPN & Secure DNS', shortName: 'Proxy / VPN', category: 'Bypass Shield', mono: 'VPN', tone: 'amber', deviceOnly: true, hint: 'Web proxies, VPN apps & private DNS' }
];

export const GLOBAL_SERVICES = SERVICES.filter((s) => !s.deviceOnly);
export const DEVICE_SERVICES = SERVICES.filter((s) => !s.globalOnly);
export const SERVICE_IDS = GLOBAL_SERVICES.map((s) => s.id);
