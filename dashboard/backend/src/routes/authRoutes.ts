import { Router } from 'express';
import { AuthController } from '../controllers/authController.js';
import { loginRateLimit } from '../middleware/loginRateLimit.js';

const router = Router();

router.post('/auth/login', loginRateLimit, AuthController.login);
router.get('/auth/me', AuthController.getMe);

export default router;
