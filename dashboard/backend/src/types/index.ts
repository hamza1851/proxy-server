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
  /** How AdGuard identifies the device: its WireGuard tunnel IP, or its ClientID for kind 'dns'. */
  ip: string;
  mac: string;
  os: string;
  status: 'online' | 'offline';
  bypassed: boolean;
  blockedServices: string[];
  /** False on devices saved before strict filtering got its own toggle, when adult included it. */
  strictSeparate: boolean;
  /** Opted out of the global malware & phishing protection. */
  allowThreats: boolean;
  customRules: string[];
  customSplash: CustomSplashConfig;
  curfew: CurfewConfig;
  /** Set while rows wiped before this time may still be in AdGuard's memory. */
  logsClearedAt?: string | null;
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

export interface QueryLogEntry {
  id: string;
  time: string;
  /** Client IP, or the ClientID for DNS-over-TLS/HTTPS queries (matches Device.ip). */
  clientIp: string;
  clientName: string;
  question: string;
  status: 'allowed' | 'blocked' | 'bypassed';
  reason?: string;
  elapsedMs: number;
}
