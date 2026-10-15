import { app } from './app.js';
import { config, securityWarnings } from './config/index.js';

app.listen(config.port, '0.0.0.0', () => {
  console.log(`[CyberProxy Backend] Running at http://0.0.0.0:${config.port}`);
  console.log(`[CyberProxy Backend] Target AdGuard: ${config.adguardHost}`);
  for (const w of securityWarnings) {
    console.warn(`[SECURITY] ${w}`);
  }
});
