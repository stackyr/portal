import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  clearAllAuthCookies,
  issueAuthCookies,
  issuePending2FACookie,
} from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { CompanySettings, User } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import {
  encryptTotpSecret,
  generateTotpSecret,
  verifyUserTotp,
} from '../services/vaultCryptoService.js';
import { ROLES } from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const userDoc = await User.findOne({ email: email.trim().toLowerCase() });

  if (!userDoc || !(await bcrypt.compare(password, userDoc.passwordHash))) {
    await appendAudit({
      actor: userDoc ? userDoc.toJSON() : { id: 'unknown', name: email },
      action: 'FAILED_LOGIN',
      resourceType: 'Session',
      resourceId: email,
      metadata: 'Invalid email or password attempt',
      req,
    });
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (userDoc.status === 'SUSPENDED' || userDoc.status === 'INACTIVE') {
    throw new ApiError(403, `Account is currently ${userDoc.status}. Contact Founder or HR.`);
  }

  const safeUser = userDoc.toJSON();
  const requires2FA =
    Boolean(userDoc.twoFactorEnabled) ||
    userDoc.role === ROLES.FOUNDER ||
    userDoc.role === ROLES.PAYOUT;

  if (requires2FA) {
    issuePending2FACookie(res, safeUser);
    return res.json({
      data: {
        requires2FA: true,
        user: {
          id: safeUser.id,
          name: safeUser.name,
          email: safeUser.email,
          role: safeUser.role,
          division: safeUser.division,
        },
      },
      message: '2FA verification required.',
    });
  }

  issueAuthCookies(res, safeUser);
  await appendAudit({
    actor: safeUser,
    action: 'USER_LOGIN',
    resourceType: 'Session',
    resourceId: safeUser.employeeId,
    metadata: `Authenticated as ${safeUser.role} (${safeUser.division}) with HttpOnly session cookie`,
    req,
  });

  return res.json({
    data: { requires2FA: false, user: safeUser },
    message: 'Login successful.',
  });
});

export const verify2FA = asyncHandler(async (req, res) => {
  const { code } = req.body;
  const userDoc = req.pendingUserDoc;
  const safeUser = req.pendingUser;

  if (!verifyUserTotp({ userDoc, code })) {
    await appendAudit({
      actor: safeUser,
      action: 'FAILED_2FA',
      resourceType: 'Session',
      resourceId: safeUser.employeeId,
      metadata: 'Invalid 6-digit TOTP authenticator code entered',
      req,
    });
    throw new ApiError(401, 'Invalid 6-digit TOTP authenticator code.');
  }

  issueAuthCookies(res, safeUser);
  await appendAudit({
    actor: safeUser,
    action: 'USER_LOGIN',
    resourceType: 'Session',
    resourceId: safeUser.employeeId,
    metadata: `2FA verified login as ${safeUser.role} (${safeUser.division})`,
    req,
  });

  return res.json({
    data: { user: safeUser },
    message: '2FA verified. Session active.',
  });
});

export const setup2FA = asyncHandler(async (req, res) => {
  const secret = generateTotpSecret();
  const encrypted = encryptTotpSecret(secret);
  await User.findByIdAndUpdate(req.user.id, {
    totpSecretEncrypted: encrypted,
    twoFactorEnabled: true,
  });

  const otpauthUrl = `otpauth://totp/STACKYR:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=STACKYR`;
  await appendAudit({
    actor: req.user,
    action: 'TOTP_2FA_ENABLED',
    resourceType: 'User',
    resourceId: req.user.id,
    metadata: 'Configured encrypted TOTP 2FA authenticator secret',
    req,
  });

  return res.json({
    data: { secret, otpauthUrl, twoFactorEnabled: true },
    message: 'TOTP 2FA secret provisioned.',
  });
});

export const logout = asyncHandler(async (req, res) => {
  clearAllAuthCookies(res);
  return res.json({ data: { loggedOut: true }, message: 'Logged out successfully.' });
});

export const getMe = asyncHandler(async (req, res) => {
  const companySettings = await CompanySettings.findById('global');
  return res.json({
    data: {
      user: req.user,
      companySettings: companySettings ? companySettings.toJSON() : null,
    },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const userDoc = await User.findOne({ email: email.trim().toLowerCase() });
  if (userDoc) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    const hash = crypto.createHash('sha256').update(rawToken).digest('hex');
    userDoc.passwordResetTokenHash = hash;
    userDoc.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await userDoc.save();

    await appendAudit({
      actor: userDoc.toJSON(),
      action: 'PASSWORD_RESET_REQUESTED',
      resourceType: 'Session',
      resourceId: userDoc.employeeId,
      metadata: 'Password reset token generated (15 min expiry)',
      req,
    });
  }

  return res.json({
    data: { sent: true },
    message: 'If an account matches this email, password reset instructions have been issued.',
  });
});

export const updateThemePrefs = asyncHandler(async (req, res) => {
  const updated = await User.findByIdAndUpdate(
    req.user.id,
    { themePrefs: req.body },
    { new: true }
  );
  if (!updated) throw new ApiError(404, 'User not found.');
  return res.json({
    data: updated.themePrefs,
    message: 'Personal theme preferences synced.',
  });
});
