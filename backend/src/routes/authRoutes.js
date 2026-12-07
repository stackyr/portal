import { Router } from 'express';
import { z } from 'zod';
import {
  confirmPasswordChange,
  forgotPassword,
  getMe,
  login,
  logout,
  requestPasswordChangeCode,
  resetPasswordWithCode,
  setup2FA,
  updateThemePrefs,
  verify2FA,
} from '../controllers/authController.js';
import { authenticate, authenticatePending2FA } from '../middleware/auth.js';
import {
  forgotPasswordLimiter,
  loginLimiter,
  passwordCodeLimiter,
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

authRouter.post(
  '/2fa/setup',
  twoFactorLimiter,
  authenticate,
  validate({
    body: z
      .object({
        currentPassword: z.string().min(1).optional(),
        currentCode: z
          .string()
          .regex(/^\d{6}$/, 'Enter a valid 6-digit TOTP code.')
          .optional(),
      })
      .optional(),
  }),
  setup2FA
);
authRouter.post('/logout', logout);
authRouter.get('/me', authenticate, getMe);
authRouter.post(
  '/forgot-password',
  forgotPasswordLimiter,
  validate({
    body: z.object({
      email: z.string().email(),
      purpose: z.enum(['create', 'reset']).optional(),
    }),
  }),
  forgotPassword
);

authRouter.post(
  '/reset-password',
  passwordCodeLimiter,
  validate({
    body: z.object({
      email: z.string().email(),
      emailCode: z.string().regex(/^\d{6}$/, 'Enter the 6-digit email recovery code.'),
      newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
      twoFactorCode: z
        .string()
        .regex(/^\d{6}$/, '2FA code must be 6 digits.')
        .optional()
        .or(z.literal('')),
    }),
  }),
  resetPasswordWithCode
);

authRouter.post(
  '/password-change/request-code',
  passwordCodeLimiter,
  authenticate,
  validate({
    body: z.object({
      currentPassword: z.string().min(1, 'Current password is required.'),
    }),
  }),
  requestPasswordChangeCode
);

authRouter.post(
  '/password-change/confirm',
  passwordCodeLimiter,
  authenticate,
  validate({
    body: z.object({
      emailCode: z.string().regex(/^\d{6}$/, 'Enter the 6-digit email verification code.'),
      newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
      twoFactorCode: z
        .string()
        .regex(/^\d{6}$/, '2FA code must be 6 digits.')
        .optional()
        .or(z.literal('')),
    }),
  }),
  confirmPasswordChange
);

export const userPrefsRouter = Router();
userPrefsRouter.put('/me/theme-prefs', authenticate, updateThemePrefs);
