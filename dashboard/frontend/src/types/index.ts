export interface CustomSplashConfig {
  enabled: boolean;
  title: string;
  badge: string;
  message: string;
  imageUrl: string;
}

export interface CurfewConfig {
  enabled: boolean;
  startHour: number;
  endHour: number;
  active: boolean;
  manualFreezeUntil: string | null;
}

/** 'wireguard' = WireGuard app peer; 'dns' = no-app device using Android Private DNS / an iOS DNS profile. */
export type DeviceKind = 'wireguard' | 'dns';

export interface Device {
  id: string;
  kind: DeviceKind;
  name: string;
  /** WireGuard tunnel IP, or the AdGuard ClientID for kind 'dns'. */
  ip: string;
  mac: string;
  os: string;
  status: 'online' | 'offline';
  bypassed: boolean;
  blockedServices: string[];
  /** Opted out of the global malware & phishing protection. */
  allowThreats: boolean;
  customRules: string[];
  customSplash: CustomSplashConfig;
  curfew: CurfewConfig;
}

/** Onboarding data for a no-app device (GET /devices/:id/dns-setup). */
export interface DnsSetup {
  androidHostname: string;
  dohUrl: string;
  iosProfile: string;
}

export interface SystemMetrics {
  cpuUsage: number;
  memoryUsage: {
    total: number;
    used: number;
    free: number;
    percentage: number;
  };
  uptime: number;
  hostname: string;
  platform: string;
}

export interface DnsMetrics {
  totalQueries: number;
  blockedQueries: number;
  blockRate: number;
  avgLatencyMs: number;
}

export interface TelemetryData {
  system: SystemMetrics;
  dns: DnsMetrics;
  services: string[];
  emergencyKillswitch: boolean;
  activeDevicesCount: number;
  totalDevicesCount: number;
  timestamp: string;
  /** 'offline' means AdGuard is unreachable; numbers are zero/empty, never simulated. */
  dataSource?: 'live' | 'offline';
  adguardIssue?: 'unreachable' | 'auth' | 'setup' | null;
}

export interface QueryLogEntry {
  id: string;
  time: string;
  clientIp: string;
  clientName: string;
  question: string;
  status: 'allowed' | 'blocked' | 'bypassed';
  reason?: string;
  elapsedMs: number;
}

export interface DeviceDomainCount {
  domain: string;
  count: number;
}

export interface DeviceMonitoringStats {
  deviceId: string;
  deviceName: string;
  bypassed: boolean;
  curfewActive: boolean;
  totalRequests24h: number;
  blockedRequests24h: number;
  topQueried: DeviceDomainCount[];
  topBlocked: DeviceDomainCount[];
  dataSource?: 'live' | 'offline';
}

export interface ActivityTally {
  count: number;
  blocked: number;
}

export interface ActivityItem extends ActivityTally {
  name: string;
  kind: 'app' | 'site';
  category: string;
}

export interface DeviceActivity {
  total: number;
  blocked: number;
  /** Half-hour slots that had traffic; start is epoch ms. */
  timeline: (ActivityTally & { start: number })[];
  categories: (ActivityTally & { id: string })[];
  /** Most used first, up to 10 per category and kind. */
  items: ActivityItem[];
  lastSeen: string | null;
}

export type TabType = 'global' | 'devices' | 'splash' | 'configs';

export interface SystemConfigItem {
  key: string;
  value: string;
  category: 'Network' | 'WireGuard' | 'DNS' | 'Security' | 'System' | 'General';
  description: string;
  isSecret: boolean;
  isSystem: boolean;
  /** step-by-step "where do I get this value" help */
  guide?: string;
  updatedAt?: string;
}

export interface RuntimeConfig {
  vpsIp: string;
  wgPort: number;
  wireguardDns: string;
}

export interface IntegrationStatus {
  adguard: { ok: boolean; issue: 'unreachable' | 'auth' | 'setup' | null };
  wireguard: { ok: boolean; peers: number };
  wgAdmin: { ok: boolean };
  https: { ok: boolean };
  database: { ok: boolean };
  vpsIp: { ok: boolean; value: string };
  enforcement: { ok: boolean };
  blockPage: { ok: boolean; mode: string | null; ip: string | null };
}

export interface ServiceDefinition {
  id: string;
  name: string;
  icon: string;
  category: 'social' | 'video' | 'entertainment' | 'danger';
}

export interface CustomWebsiteRule {
  domain: string;
  name?: string;
  category?: string;
  enabled?: boolean;
}

export interface OperatorUser {
  username: string;
  role: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: OperatorUser;
  error?: string;
}

export interface DeviceStorageStat {
  deviceId: string;
  deviceName: string;
  clientIp: string;
  recordCount: number;
}

export interface MonitoringStorageStats {
  totalRecords: number;
  retentionDays: number;
  oldestRecord: string | null;
  newestRecord: string | null;
  expiredRecordsCount: number;
  devices: DeviceStorageStat[];
}

export interface PurgeResult {
  success: boolean;
  deletedCount: number;
  target: string;
  cutoffDate: string | null;
  message: string;
}
