
/**
 * Thin client for wg-easy's HTTP API (v14), used to create/delete WireGuard peers from the panel.
 * Needs the *plain* wg-easy password (WG_ADMIN_PASSWORD) – wg-easy itself only stores the bcrypt hash.
 */
const BASE = (process.env.WG_HOST || 'http://localhost:51821').replace(/\/$/, '');
const TIMEOUT = 8000;

export const wgAdminConfigured = (): boolean => Boolean(process.env.WG_ADMIN_PASSWORD);

const call = async (cookie: string | null, method: string, path: string, body?: unknown): Promise<Response> =>
  fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT)
  });

const session = async (): Promise<string> => {
  if (!wgAdminConfigured()) throw new Error('WG_ADMIN_PASSWORD is not set in .env – the panel cannot manage WireGuard devices');
  let res: Response;
  try {
    res = await call(null, 'POST', '/api/session', { password: process.env.WG_ADMIN_PASSWORD });
  } catch {
    throw new Error(`wg-easy is unreachable at ${BASE}`);
  }
  if (!res.ok) throw new Error('wg-easy rejected WG_ADMIN_PASSWORD (it must be the password whose bcrypt hash is WG_ADMIN_PASSWORD_HASH)');
  const cookie = (res.headers.get('set-cookie') || '').split(';')[0];
  if (!cookie) throw new Error('wg-easy did not return a session');
  return cookie;
};

export class WgEasyService {
  /** Creates a peer and returns its id. */
  public static async createClient(name: string): Promise<string> {
    const cookie = await session();
    const res = await call(cookie, 'POST', '/api/wireguard/client', { name });
    if (!res.ok) throw new Error(`wg-easy could not create the device (HTTP ${res.status})`);
    const list: any[] = await (await call(cookie, 'GET', '/api/wireguard/client')).json();
    const created = list.filter((c) => c.name === name).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
    if (!created) throw new Error('Device created but not found in wg-easy');
    return String(created.id);
  }

  public static async deleteClient(id: string): Promise<void> {
    const cookie = await session();
    const res = await call(cookie, 'DELETE', `/api/wireguard/client/${encodeURIComponent(id)}`);
    if (!res.ok) throw new Error(`wg-easy could not delete the device (HTTP ${res.status})`);
  }
}
