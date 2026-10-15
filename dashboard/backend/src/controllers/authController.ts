import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { AdminService } from '../services/adminService.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { recordLoginFailure, clearLoginFailures } from '../middleware/loginRateLimit.js';

export class AuthController {
  public static async login(req: Request, res: Response): Promise<void> {
    try {
      const { username, password } = req.body ?? {};
      if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
        res.status(400).json({ error: 'Username/ID and password are required' });
        return;
      }

      const authenticated = await AdminService.verify(username, password);
      const userRole = 'operator';

      if (!authenticated) {
        recordLoginFailure(req);
        res.status(401).json({ error: 'Invalid Operator ID or Access Key' });
        return;
      }
      clearLoginFailures(req);

      const token = jwt.sign(
        { username, role: userRole },
        config.jwtSecret,
        { expiresIn: '7d' }
      );

      res.json({
        success: true,
        token,
        user: {
          username,
          role: userRole
        },
        message: 'OPERATOR CREDENTIALS VERIFIED // ACCESS GRANTED'
      });
    } catch (err) {
      console.error('[AuthController] Login error:', err);
      res.status(500).json({ error: 'Authentication internal error' });
    }
  }

  public static async changePassword(req: AuthRequest, res: Response): Promise<void> {
    const { currentPassword, newPassword } = req.body ?? {};
    if (!req.user || typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
      res.status(400).json({ error: 'currentPassword and newPassword are required' });
      return;
    }
    try {
      const err = await AdminService.changePassword(currentPassword, newPassword);
      if (err) {
        recordLoginFailure(req); // brute-forcing the current password through this endpoint shares the login limiter
        res.status(400).json({ error: err });
        return;
      }
      // every older token is now invalid; hand this session a fresh one
      const token = jwt.sign({ username: req.user.username, role: req.user.role }, config.jwtSecret, { expiresIn: '7d' });
      res.json({ success: true, token, message: 'Password changed. Other sessions have been signed out.' });
    } catch (e) {
      console.error('[AuthController] Change password error:', e);
      res.status(500).json({ error: 'Could not change password' });
    }
  }

  public static getMe(req: AuthRequest, res: Response): void {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json({
      success: true,
      user: req.user
    });
  }
}
