import { Request, Response } from 'express';
import { DeviceService } from '../services/deviceService.js';
import { CustomSplashConfig } from '../types/index.js';

/** Escape for HTML text *and* attribute contexts. Splash fields are operator-supplied but rendered to other devices. */
export const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeImageUrl = (v: unknown): string => {
  if (typeof v !== 'string' || !v.trim()) return '';
  try {
    const u = new URL(v.trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
};

const DEFAULT_SPLASH: CustomSplashConfig = {
  enabled: true,
  title: 'ACCESS RESTRICTED BY CYBER OPERATOR',
  badge: '⛔',
  message: 'This domain violates proxy policy. Return to authorized terminals.',
  imageUrl: ''
};

const clean = (v: unknown, max: number, fallback: string): string => (typeof v === 'string' ? v.slice(0, max) : fallback);

export class SplashController {
  public static async updateSplash(req: Request, res: Response): Promise<void> {
    try {
      const raw = req.body?.splash;
      const deviceId = req.params.id;

      if (!raw || typeof raw !== 'object') {
        res.status(400).json({ error: 'splash object is required' });
        return;
      }
      if (raw.imageUrl && !safeImageUrl(raw.imageUrl)) {
        res.status(400).json({ error: 'imageUrl must be an http(s) URL' });
        return;
      }

      const device = await DeviceService.getById(deviceId);
      if (!device) {
        res.status(404).json({ error: 'Device not found' });
        return;
      }

      // whitelist + bound every field (no arbitrary keys into the store)
      const splash: CustomSplashConfig = {
        enabled: Boolean(raw.enabled),
        title: clean(raw.title, 120, DEFAULT_SPLASH.title),
        badge: clean(raw.badge, 8, DEFAULT_SPLASH.badge),
        message: clean(raw.message, 500, DEFAULT_SPLASH.message),
        imageUrl: safeImageUrl(raw.imageUrl)
      };

      const updated = await DeviceService.updateSplashConfig(deviceId, splash);
      res.json({ success: true, device: updated, message: `Custom block screen updated for ${device.name}` });
    } catch {
      res.status(500).json({ error: 'Failed to update splash' });
    }
  }

  public static async renderBlockedPage(req: Request, res: Response): Promise<void> {
    try {
      const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const clientIp = (fwd || req.socket.remoteAddress || '').replace('::ffff:', '');
      const devices = await DeviceService.getAll();
      const matchedDevice = devices.find((d) => d.ip === clientIp);
      const splash: CustomSplashConfig = { ...DEFAULT_SPLASH, ...(matchedDevice?.customSplash || {}) };

      const rawDomain = typeof req.query.domain === 'string' ? req.query.domain : req.hostname || 'restricted-node.local';
      const targetDomain = rawDomain.slice(0, 253);
      const image = safeImageUrl(splash.imageUrl);

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      // No scripts at all; inline CSS only; images may come from any http(s) host (operator-chosen).
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src http: https: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");

      if (!splash.enabled) {
        res.status(403).send(`<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Blocked</title><style>body{background:#04070a;color:#86a396;font:14px ui-monospace,Menlo,monospace;display:grid;place-items:center;min-height:100vh;margin:0}</style></head><body>DNS_PROBE_FINISHED_NXDOMAIN</body></html>`);
        return;
      }

      res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex">
  <title>CYBERPROXY // RESTRICTED ACCESS</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    html,body{height:100%}
    body{background:#04070a;background-image:linear-gradient(rgba(61,255,162,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(61,255,162,.04) 1px,transparent 1px);background-size:44px 44px;color:#d6efe4;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;display:flex;align-items:center;justify-content:center;padding:1.25rem;position:relative;overflow-x:hidden}
    body::after{content:"";position:fixed;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,0) 0 2px,rgba(0,0,0,.16) 2px 3px),radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.7))}
    .card{position:relative;width:100%;max-width:480px;background:linear-gradient(180deg,rgba(13,23,30,.96),rgba(6,12,16,.96));border:1px solid rgba(255,74,104,.4);box-shadow:0 0 60px -10px rgba(255,74,104,.35);padding:2.25rem 1.75rem;text-align:center;border-radius:4px;z-index:2}
    .card::before,.card::after{content:"";position:absolute;width:14px;height:14px;border:2px solid #ff4a68}
    .card::before{top:-1px;left:-1px;border-right:0;border-bottom:0}
    .card::after{bottom:-1px;right:-1px;border-left:0;border-top:0}
    .badge{font-size:3.5rem;line-height:1;margin-bottom:1rem;display:block;animation:float 2.5s ease-in-out infinite}
    h1{font-family:"Chakra Petch",ui-sans-serif,system-ui,sans-serif;color:#ff4a68;font-size:1.3rem;margin-bottom:.9rem;letter-spacing:.14em;text-transform:uppercase;overflow-wrap:anywhere;text-shadow:0 0 18px rgba(255,74,104,.45)}
    .tag{display:inline-block;max-width:100%;background:rgba(255,74,104,.1);border:1px solid rgba(255,74,104,.35);padding:.3rem .8rem;border-radius:2px;color:#ff8da1;font-size:.8rem;margin-bottom:1.25rem;overflow-wrap:anywhere}
    p{color:#86a396;font-size:.95rem;line-height:1.65;margin-bottom:1.5rem;overflow-wrap:anywhere}
    .img{margin-bottom:1.25rem;border-radius:2px;overflow:hidden;border:1px solid #163029}
    .img img{width:100%;height:170px;object-fit:cover;display:block}
    .meta{display:flex;justify-content:space-between;gap:1rem;border-top:1px dashed #163029;padding-top:.9rem;font-size:.72rem;color:#4f665c}
    .meta span{overflow-wrap:anywhere}
    @keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
    @media (prefers-reduced-motion:reduce){.badge{animation:none}}
  </style>
</head>
<body>
  <main class="card">
    <span class="badge" aria-hidden="true">${esc(splash.badge || '⛔')}</span>
    <h1>${esc(splash.title || 'SECURITY LOCKOUT')}</h1>
    <div class="tag">TARGET: ${esc(targetDomain)}</div>
    ${image ? `<div class="img"><img src="${esc(image)}" alt="" referrerpolicy="no-referrer"></div>` : ''}
    <p>${esc(splash.message || 'Access to this target has been denied by your network administrator.')}</p>
    <div class="meta"><span>DEVICE: ${esc(matchedDevice?.name || 'TERMINAL')}</span><span>IP: ${esc(clientIp)}</span></div>
  </main>
</body>
</html>`);
    } catch (err) {
      res.status(500).send('Security error rendering lockout portal.');
    }
  }
}
