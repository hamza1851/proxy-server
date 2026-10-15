import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Automatically load .env file if present
const envCandidates = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '../../../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(process.cwd(), '../.env')
];
for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    try {
      if (typeof (process as any).loadEnvFile === 'function') {
        (process as any).loadEnvFile(envPath);
      } else {
        const content = fs.readFileSync(envPath, 'utf-8');
        content.split('\n').forEach((line) => {
          const trimmed = line.trim();
          if (trimmed && !trimmed.startsWith('#')) {
            const eqIdx = trimmed.indexOf('=');
            if (eqIdx > 0) {
              const k = trimmed.slice(0, eqIdx).trim();
              const v = trimmed.slice(eqIdx + 1).trim().replace(/^['"]|['"]$/g, '');
              if (!process.env[k]) process.env[k] = v;
            }
          }
        });
      }
    } catch {
      // Keep resilient
    }
    break;
  }
}

const resolveDataPath = (): string => {
  if (process.env.DATA_PATH) return process.env.DATA_PATH;
  const candidates = [
    path.resolve(__dirname, '../../data/devices.json'),
    path.resolve(process.cwd(), 'data/devices.json'),
    path.resolve(process.cwd(), 'backend/data/devices.json')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
};

// wg-easy's client list: mounted at /etc/wireguard in docker, ./wireguard-data when running from the repo
const resolveWgConfig = (): string => {
  if (process.env.WG_CONFIG_PATH) return process.env.WG_CONFIG_PATH;
  const candidates = [
    '/etc/wireguard/wg0.json',
    path.resolve(process.cwd(), '../../wireguard-data/wg0.json'),
    path.resolve(process.cwd(), 'wireguard-data/wg0.json')
  ];
  return candidates.find((c) => fs.existsSync(c)) || candidates[0];
};

const resolveFrontendDist = (): string => {
  if (process.env.FRONTEND_DIST_PATH) return process.env.FRONTEND_DIST_PATH;
  const candidates = [
    path.resolve(__dirname, '../../../frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
    path.resolve(process.cwd(), 'frontend/dist'),
    '/app/frontend/dist'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
};

const KNOWN_DEFAULT_PASSWORD = 'ProxyMaster2025!';
const KNOWN_DEFAULT_JWT_SECRETS = ['cyber-proxy-super-secret-key-2025', 'cyber-proxy-super-secret-key-2025-change-me', 'change-me', ''];

const rawJwt = process.env.JWT_SECRET || '';
const jwtIsDefault = KNOWN_DEFAULT_JWT_SECRETS.includes(rawJwt);
// The old fallback secret is public (it lives in the repo), so anyone could forge an admin token.
// If it is unset / still the published value, use a random per-boot secret instead (sessions reset on restart).
const jwtSecret = jwtIsDefault ? crypto.randomBytes(48).toString('hex') : rawJwt;

const adminPassword = process.env.PANEL_ADMIN_PASSWORD || KNOWN_DEFAULT_PASSWORD;
const adguardPass = process.env.ADGUARD_PASS || KNOWN_DEFAULT_PASSWORD;

export const securityWarnings: string[] = [];
if (jwtIsDefault) {
  securityWarnings.push('JWT_SECRET is unset or still the published default – using a random per-boot secret. Set a long random JWT_SECRET in .env to keep sessions across restarts.');
}
if (adminPassword === KNOWN_DEFAULT_PASSWORD) {
  securityWarnings.push('PANEL_ADMIN_PASSWORD is still the published default "ProxyMaster2025!" – anyone who has read the repo can log in. Change it in .env NOW.');
}

export const config = {
  port: Number(process.env.PORT) || Number(process.env.DASHBOARD_PORT) || 8000,
  // Inside docker-compose this is set to http://10.2.0.100:80. Running the backend directly on your machine
  // (pnpm dev) it talks to the AdGuard container's published web port (see docker-compose.dev.yml).
  adguardHost: process.env.ADGUARD_HOST || 'http://localhost:8080',
  // AdGuard's first-run wizard port (published as 3001 in docker-compose.dev.yml, 3000 inside docker-compose)
  adguardSetupUrl: process.env.ADGUARD_SETUP_URL || '',
  adguardUser: process.env.ADGUARD_USER || 'admin',
  adguardPass,
  dataPath: resolveDataPath(),
  frontendDistPath: resolveFrontendDist(),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret,
  adminUser: process.env.PANEL_ADMIN_USER || 'admin',
  adminPassword,
  vpsPublicIp: process.env.VPS_PUBLIC_IP || '',
  wgPort: Number(process.env.WG_PORT) || 51820,
  // wg-easy's client list (mount ./wireguard-data read-only into the panel container)
  // port-80 listener that serves the block screen to anyone AdGuard redirects here
  blockPagePort: Number(process.env.BLOCK_PAGE_PORT ?? 80),
  wgConfigPath: resolveWgConfig()
} as const;
