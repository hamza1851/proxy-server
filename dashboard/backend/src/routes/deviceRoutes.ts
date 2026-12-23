import { Router } from 'express';
import { DevicesController } from '../controllers/devicesController.js';
import { SplashController } from '../controllers/splashController.js';

const router = Router();

router.get('/devices', DevicesController.getAll);
router.post('/devices', DevicesController.create);
router.delete('/devices/:id', DevicesController.remove);
router.get('/devices/:id', DevicesController.getById);
router.put('/devices/:id', DevicesController.update);
router.post('/devices/:id/bypass', DevicesController.toggleBypass);
router.post('/devices/:id/allow-threats', DevicesController.setAllowThreats);
router.post('/devices/:id/freeze', DevicesController.freezeDevice);
router.get('/devices/:id/wg-config', DevicesController.getWireGuardConfig);
router.get('/devices/:id/dns-setup', DevicesController.getDnsSetup);
router.put('/devices/:id/curfew', DevicesController.setCurfew);
router.get('/devices/:id/monitoring', DevicesController.getDeviceMonitoring);
router.get('/devices/:id/activity', DevicesController.getDeviceActivity);
router.post('/devices/:id/splash', SplashController.updateSplash);

export default router;
