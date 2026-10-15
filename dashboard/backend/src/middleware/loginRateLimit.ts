import { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 8;
const buckets = new Map<string, Bucket>();

const keyOf = (req: Request): string => req.ip || req.socket.remoteAddress || 'unknown';

// prune expired buckets so the map can't grow without bound
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}, 60 * 1000).unref();

/** Blocks an IP for the rest of the window after MAX_FAILURES failed logins. */
export function loginRateLimit(req: Request, res: Response, next: NextFunction): void {
  const b = buckets.get(keyOf(req));
  if (b && b.resetAt > Date.now() && b.count >= MAX_FAILURES) {
    const retry = Math.ceil((b.resetAt - Date.now()) / 1000);
    res.setHeader('Retry-After', String(retry));
    res.status(429).json({ error: `Too many failed attempts. Try again in ${Math.ceil(retry / 60)} min.` });
    return;
  }
  next();
}

export function recordLoginFailure(req: Request): void {
  const k = keyOf(req);
  const now = Date.now();
  const b = buckets.get(k);
  if (!b || b.resetAt <= now) buckets.set(k, { count: 1, resetAt: now + WINDOW_MS });
  else b.count += 1;
}

export function clearLoginFailures(req: Request): void {
  buckets.delete(keyOf(req));
}
