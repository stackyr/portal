import { Router } from 'express';
import { z } from 'zod';
import {
  forgotPassword,
  getMe,
  login,
  logout,
  setup2FA,
  updateThemePrefs,
  verify2FA,
} from '../controllers/authController.js';
import { authenticate, authenticatePending2FA } from '../middleware/auth.js';
import {
  forgotPasswordLimiter,
  loginLimiter,
  twoFactorLimiter,
} from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';

export const authRouter = Router();

authRouter.post(
  '/login',
  loginLimiter,
  validate({
    body: z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }),
  }),
  login
);

authRouter.post(
  '/2fa/verify',
  twoFactorLimiter,
  authenticatePending2FA,
  validate({
    body: z.object({
      code: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit TOTP code.'),
    }),
  }),
  verify2FA
);

authRouter.post('/2fa/setup', authenticate, setup2FA);
authRouter.post('/logout', logout);
authRouter.get('/me', authenticate, getMe);
authRouter.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate({ body: z.object({ email: z.string().email() }) }),
  forgotPassword
);

export const userPrefsRouter = Router();
userPrefsRouter.put('/me/theme-prefs', authenticate, updateThemePrefs);
