import express from 'express';
import { app } from './app.js';
import { SplashController } from './controllers/splashController.js';
import { config, securityWarnings } from './config/index.js';

// Blocked domains resolve to this host (AdGuard blocking_mode=custom_ip); any path on port 80 shows the block screen.
if (config.blockPagePort > 0 && config.blockPagePort !== config.port) {
  const blockApp = express();
  blockApp.disable('x-powered-by');
  blockApp.use(SplashController.renderBlockedPage);
  blockApp.listen(config.blockPagePort, '0.0.0.0', () => console.log(`[CyberProxy Backend] Block page listening on :${config.blockPagePort}`)).on('error', (e) => console.warn(`[BlockPage] cannot bind :${config.blockPagePort}: ${e.message}`));
}

app.listen(config.port, '0.0.0.0', () => {
  console.log(`[CyberProxy Backend] Running at http://0.0.0.0:${config.port}`);
  console.log(`[CyberProxy Backend] Target AdGuard: ${config.adguardHost}`);
  for (const w of securityWarnings) {
    console.warn(`[SECURITY] ${w}`);
  }
});
