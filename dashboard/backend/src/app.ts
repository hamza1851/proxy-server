import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { config } from './config/index.js';
import apiRouter from './routes/index.js';
import { SplashController } from './controllers/splashController.js';
import { authMiddleware } from './middleware/authMiddleware.js';
import { connectDatabase } from './db/connection.js';
import { CleanupService } from './services/cleanupService.js';
import { AdGuardService } from './services/adguardService.js';
import { RuleSyncService } from './services/ruleSyncService.js';
import { AdGuardLogService } from './services/adguardLogService.js';
import { ActivityService } from './services/activityService.js';

export const app = express();

app.disable('x-powered-by');
// behind the Caddy TLS proxy: trust X-Forwarded-* from private (docker) ranges so req.ip / req.secure are the real client's
app.set('trust proxy', 'loopback, linklocal, uniquelocal');
app.use(cors());
app.use(express.json({ limit: '256kb' }));

// Baseline hardening headers for the panel itself (the /blocked page sets its own stricter CSP)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.path !== '/blocked') {
    res.setHeader('X-Frame-Options', 'DENY');
  }
  next();
});

AdGuardService.ensureSetup().catch(() => {});

// Initialize MongoDB Connection (resilient with local fallback)
connectDatabase()
  .catch((err) => console.warn('[Database] Initial connection attempt error:', err))
  .then(async () => {
    CleanupService.initScheduledRetentionJob();
    RuleSyncService.startScheduler();
    // first: it knows which wiped rows the activity counts must leave out
    await AdGuardLogService.startScheduler();
    ActivityService.startScheduler();
  });

// API endpoints (with auth protection)
app.use('/api', authMiddleware as any, apiRouter);

// Blocked Splash endpoint (rendered when client visits restricted page)
app.get('/blocked', SplashController.renderBlockedPage);

// Serve Frontend Vite Dist in production
if (fs.existsSync(config.frontendDistPath)) {
  app.use(express.static(config.frontendDistPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(config.frontendDistPath, 'index.html'));
  });
}
