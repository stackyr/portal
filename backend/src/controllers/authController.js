import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import {
  clearAllAuthCookies,
  issueAuthCookies,
  issuePending2FACookie,
} from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { CompanySettings, User } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { sendPortalEmail, sendPortalEmailInBackground } from '../services/emailService.js';
import { pushNotification } from '../services/notificationService.js';
import {
  encryptTotpSecret,
  generateTotpSecret,
  verifyUserTotp,
} from '../services/vaultCryptoService.js';
import { ROLES } from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';

function hashOtpCode(code) {
  return crypto.createHash('sha256').update(String(code || '').trim()).digest('hex');
}

function timingSafeHexEqual(hexA, hexB) {
  if (!hexA || !hexB || hexA.length !== hexB.length) return false;
  return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
}

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const userDoc = await User.findOne({ email: email.trim().toLowerCase() });

  if (userDoc?.needsPasswordSetup) {
    throw new ApiError(
      401,
      'Password not set yet. Click "Create Password" below to verify your email via OTP and set your password.'
    );
  }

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
    Boolean(userDoc.totpSecretEncrypted) &&
    (Boolean(userDoc.twoFactorEnabled) ||
      userDoc.role === ROLES.FOUNDER ||
      userDoc.role === ROLES.PAYOUT);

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
    try {
      await appendAudit({
        actor: safeUser,
        action: 'FAILED_2FA',
        resourceType: 'Session',
        resourceId: safeUser.employeeId,
        metadata: 'Invalid 6-digit TOTP authenticator code entered',
        req,
      });
    } catch (auditErr) {
      console.error('[STACKYR 2FA Fail Audit Error]', auditErr);
    }
    try {
      await pushNotification({
        recipientRoles: ['FOUNDER'],
        recipientUserIds: [safeUser.id],
        division: safeUser.division || 'ALL',
        category: 'STATUS',
        type: 'FAILED_2FA_ALERT',
        title: 'Security Alert: Failed 2FA Login Attempt',
        message: `An invalid 6-digit TOTP code was submitted for ${safeUser.name} (${safeUser.email}).`,
        link: '/audit-logs',
        emailPriority: 'CRITICAL',
      });
    } catch (notifErr) {
      console.error('[STACKYR 2FA Fail Notification Error]', notifErr);
    }
    throw new ApiError(401, 'Invalid 6-digit TOTP authenticator code.');
  }

  issueAuthCookies(res, safeUser);
  try {
    await appendAudit({
      actor: safeUser,
      action: 'USER_LOGIN',
      resourceType: 'Session',
      resourceId: safeUser.employeeId,
      metadata: `2FA verified login as ${safeUser.role} (${safeUser.division})`,
      req,
    });
  } catch (auditErr) {
    console.error('[STACKYR 2FA Success Audit Error]', auditErr);
  }

  return res.json({
    data: { user: safeUser },
    message: '2FA verified. Session active.',
  });
});

export const setup2FA = asyncHandler(async (req, res) => {
  const userDoc = await User.findById(req.user.id);
  if (!userDoc) {
    throw new ApiError(404, 'Authenticated user not found.');
  }

  const hasExistingTotp = Boolean(userDoc.twoFactorEnabled && userDoc.totpSecretEncrypted);
  if (hasExistingTotp) {
    const currentPassword = String(req.body?.currentPassword || '');
    const currentCode = String(req.body?.currentCode || '').trim();
    const validPassword = currentPassword
      ? await bcrypt.compare(currentPassword, userDoc.passwordHash)
      : false;
    const validTotp = currentCode ? verifyUserTotp({ userDoc, code: currentCode }) : false;

    if (!validPassword && !validTotp) {
      await appendAudit({
        actor: req.user,
        action: 'FAILED_2FA_ROTATION',
        resourceType: 'User',
        resourceId: req.user.id,
        metadata: 'Blocked TOTP secret rotation without current password or valid TOTP verification',
        req,
      });
      throw new ApiError(
        401,
        'Enter your current password or existing 6-digit authenticator code to rotate your 2FA secret.'
      );
    }
  }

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

  await sendPortalEmailInBackground({
    to: [req.user.email],
    subject: '[STACKYR Security] TOTP Two-Factor Authentication Enabled',
    headline: 'Two-Factor Authentication Activated',
    badgeText: 'SECURITY UPDATE',
    templateKey: 'SECURITY_ADVISORY',
    category: 'SECURITY',
    priority: 'HIGH',
    bodyText: `Hi ${req.user.name}, TOTP Two-Factor Authentication has been configured on your STACKYR OS account. Changing your password or unlocking vaults will require verification.`,
    ctaLabel: 'Review Profile & Security',
    ctaPath: '/settings/profile',
    sentByUser: req.user,
    metadataSummary: '2FA enrollment confirmation email',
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

export const requestPasswordChangeCode = asyncHandler(async (req, res) => {
  const { currentPassword } = req.body;
  const userDoc = await User.findById(req.user.id);
  if (!userDoc) throw new ApiError(404, 'Authenticated user not found.');

  const validCurrent = await bcrypt.compare(currentPassword, userDoc.passwordHash);
  if (!validCurrent) {
    await appendAudit({
      actor: req.user,
      action: 'PASSWORD_CHANGE_CURRENT_MISMATCH',
      resourceType: 'User',
      resourceId: userDoc.id,
      metadata: 'Incorrect current password supplied during password change verification',
      req,
    });
    throw new ApiError(401, 'Current password is incorrect.');
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  userDoc.passwordChangeCodeHash = hashOtpCode(otpCode);
  userDoc.passwordChangeCodeExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
  userDoc.passwordChangeAttempts = 0;
  await userDoc.save();

  const emailLog = await sendPortalEmail({
    to: [userDoc.email],
    subject: '[STACKYR Security] Password Change Verification Code',
    headline: 'Authorize Your Password Change',
    badgeText: 'OTP SECURITY',
    templateKey: 'SECURITY_OTP',
    category: 'SECURITY',
    priority: 'HIGH',
    bodyText: `Hi ${userDoc.name}, enter the 6-digit verification code below to confirm your password change request.${
      userDoc.twoFactorEnabled || userDoc.role === ROLES.FOUNDER || userDoc.role === ROLES.PAYOUT
        ? ' Your account also has 2FA enabled, so your 6-digit Authenticator code will be required.'
        : ''
    }`,
    otpCode,
    highlights: [
      { label: 'Account', value: `${userDoc.name} (${userDoc.email})` },
      { label: 'Role Scope', value: `${userDoc.role} • ${userDoc.division}` },
      { label: 'Expiry', value: '10 Minutes' },
    ],
    sentByUser: req.user,
    metadataSummary: 'Password change email OTP issued',
    forceSend: true,
    throwOnError: true,
  });

  await appendAudit({
    actor: req.user,
    action: 'PASSWORD_CHANGE_CODE_ISSUED',
    resourceType: 'User',
    resourceId: userDoc.id,
    metadata: `Issued 6-digit email verification code (${emailLog?.provider || 'SMTP'})`,
    req,
  });

  const requires2FA =
    Boolean(userDoc.twoFactorEnabled) ||
    userDoc.role === ROLES.FOUNDER ||
    userDoc.role === ROLES.PAYOUT;

  return res.json({
    data: {
      sent: true,
      requires2FA,
      expiresInSeconds: 600,
      emailMasked: userDoc.email.replace(/(.{2}).+(@.+)/, '$1***$2'),
      ...(emailLog?.previewUrl ? { previewUrl: emailLog.previewUrl } : {}),
    },
    message: '6-digit verification code sent to your email address.',
  });
});

export const confirmPasswordChange = asyncHandler(async (req, res) => {
  const { emailCode, newPassword, twoFactorCode } = req.body;
  const userDoc = await User.findById(req.user.id);
  if (!userDoc) throw new ApiError(404, 'Authenticated user not found.');

  if (
    !userDoc.passwordChangeCodeHash ||
    !userDoc.passwordChangeCodeExpiresAt ||
    userDoc.passwordChangeCodeExpiresAt.getTime() < Date.now()
  ) {
    throw new ApiError(400, 'Email verification code is missing or expired. Request a new code.');
  }

  if ((userDoc.passwordChangeAttempts || 0) >= 5) {
    userDoc.passwordChangeCodeHash = '';
    userDoc.passwordChangeCodeExpiresAt = null;
    await userDoc.save();
    throw new ApiError(429, 'Too many wrong email codes. Please request a fresh verification code.');
  }

  const submittedHash = hashOtpCode(emailCode);
  if (!timingSafeHexEqual(submittedHash, userDoc.passwordChangeCodeHash)) {
    userDoc.passwordChangeAttempts = (userDoc.passwordChangeAttempts || 0) + 1;
    await userDoc.save();
    await appendAudit({
      actor: req.user,
      action: 'PASSWORD_CHANGE_OTP_FAILED',
      resourceType: 'User',
      resourceId: userDoc.id,
      metadata: `Invalid email verification code attempt #${userDoc.passwordChangeAttempts}`,
      req,
    });
    throw new ApiError(401, 'Invalid 6-digit email verification code.');
  }

  const requires2FA =
    Boolean(userDoc.twoFactorEnabled) ||
    userDoc.role === ROLES.FOUNDER ||
    userDoc.role === ROLES.PAYOUT;

  if (requires2FA) {
    if (!twoFactorCode || !verifyUserTotp({ userDoc, code: twoFactorCode })) {
      await appendAudit({
        actor: req.user,
        action: 'PASSWORD_CHANGE_2FA_FAILED',
        resourceType: 'User',
        resourceId: userDoc.id,
        metadata: 'Password change blocked: invalid or missing TOTP 2FA verification code',
        req,
      });
      throw new ApiError(
        401,
        '2FA Authenticator code is required and must be valid to complete password change.'
      );
    }
  }

  const sameAsOld = await bcrypt.compare(newPassword, userDoc.passwordHash);
  if (sameAsOld) {
    throw new ApiError(400, 'New password must be different from your current password.');
  }

  const saltRounds = env.isTest ? 4 : 10;
  userDoc.passwordHash = await bcrypt.hash(newPassword, saltRounds);
  userDoc.passwordChangeCodeHash = '';
  userDoc.passwordChangeCodeExpiresAt = null;
  userDoc.passwordChangeAttempts = 0;
  userDoc.tokenVersion = Number(userDoc.tokenVersion || 0) + 1;
  await userDoc.save();

  const safeUser = userDoc.toJSON();
  issueAuthCookies(res, safeUser);

  await appendAudit({
    actor: safeUser,
    action: 'PASSWORD_CHANGED',
    resourceType: 'User',
    resourceId: safeUser.id,
    metadata: `Password changed via Email OTP${requires2FA ? ' + TOTP 2FA' : ''}; prior sessions revoked`,
    req,
  });

  await pushNotification({
    recipientRoles: ['FOUNDER'],
    recipientUserIds: [safeUser.id],
    division: safeUser.division || 'ALL',
    category: 'STATUS',
    type: 'PASSWORD_CHANGED',
    title: 'Account Password Changed',
    message: `${safeUser.name} (${safeUser.email}) successfully rotated their password via Email Verification Code${
      requires2FA ? ' and 2FA Authenticator' : ''
    }. All previous sessions were invalidated.`,
    link: '/settings/profile',
    emailPriority: 'HIGH',
  });

  return res.json({
    data: { changed: true, user: safeUser },
    message: 'Password updated successfully. All other sessions have been signed out.',
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email, purpose = 'reset' } = req.body;
  const userDoc = await User.findOne({ email: email.trim().toLowerCase() });
  let previewUrl = '';
  let requires2FA = false;
  let needsPasswordSetup = false;

  if (userDoc) {
    const otpCode = String(crypto.randomInt(100000, 1000000));
    userDoc.passwordResetTokenHash = hashOtpCode(otpCode);
    userDoc.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    userDoc.passwordResetAttempts = 0;
    await userDoc.save();

    needsPasswordSetup = Boolean(userDoc.needsPasswordSetup);
    const isCreateFlow = purpose === 'create' || needsPasswordSetup;
    requires2FA =
      !needsPasswordSetup &&
      Boolean(userDoc.totpSecretEncrypted) &&
      (Boolean(userDoc.twoFactorEnabled) ||
        userDoc.role === ROLES.FOUNDER ||
        userDoc.role === ROLES.PAYOUT);

    const log = await sendPortalEmail({
      to: [userDoc.email],
      subject: isCreateFlow
        ? '[STACKYR Onboarding] Create Your Workspace Password — Verification Code'
        : '[STACKYR Security] Password Recovery Code',
      headline: isCreateFlow
        ? 'Create Your STACKYR Login Password'
        : 'Password Recovery Verification Code',
      badgeText: isCreateFlow ? 'CREATE PASSWORD OTP' : 'ACCOUNT RECOVERY',
      templateKey: 'SECURITY_OTP',
      category: 'SECURITY',
      priority: 'HIGH',
      bodyText: isCreateFlow
        ? `Hi ${userDoc.name}, enter the 6-digit verification code below to verify your email and create your STACKYR OS login password.${
            requires2FA ? ' Because 2FA is active on this account, your 6-digit Authenticator code is also required.' : ''
          }`
        : `Use the 6-digit recovery code below to reset your STACKYR OS password.${
            requires2FA ? ' Because 2FA is active on this account, your 6-digit Authenticator code is also required.' : ''
          }`,
      otpCode,
      highlights: [
        { label: 'Account Email', value: userDoc.email },
        { label: 'Code Lifetime', value: '15 Minutes' },
      ],
      ctaLabel: isCreateFlow ? 'Create Password' : 'Open Password Reset',
      ctaPath: isCreateFlow
        ? `/create-password?email=${encodeURIComponent(userDoc.email)}`
        : '/forgot-password',
      metadataSummary: isCreateFlow
        ? 'Initial password setup 6-digit email OTP dispatched'
        : 'Password reset 6-digit email OTP dispatched',
      forceSend: true,
    });
    if (log?.previewUrl) previewUrl = log.previewUrl;

    await appendAudit({
      actor: userDoc.toJSON(),
      action: isCreateFlow ? 'PASSWORD_CREATE_OTP_REQUESTED' : 'PASSWORD_RESET_REQUESTED',
      resourceType: 'Session',
      resourceId: userDoc.employeeId,
      metadata: `${isCreateFlow ? 'Initial password setup' : 'Password reset'} 6-digit email OTP generated (15 min expiry)`,
      req,
    });
  }

  return res.json({
    data: {
      sent: true,
      requires2FA,
      needsPasswordSetup,
      ...(previewUrl ? { previewUrl } : {}),
    },
    message: 'If an account matches this email, a 6-digit verification OTP has been sent.',
  });
});

export const resetPasswordWithCode = asyncHandler(async (req, res) => {
  const { email, emailCode, newPassword, twoFactorCode } = req.body;
  const userDoc = await User.findOne({ email: email.trim().toLowerCase() });

  if (
    !userDoc ||
    !userDoc.passwordResetTokenHash ||
    !userDoc.passwordResetExpiresAt ||
    userDoc.passwordResetExpiresAt.getTime() < Date.now()
  ) {
    throw new ApiError(400, 'Verification code is invalid or expired.');
  }

  if ((userDoc.passwordResetAttempts || 0) >= 5) {
    userDoc.passwordResetTokenHash = '';
    userDoc.passwordResetExpiresAt = null;
    await userDoc.save();
    throw new ApiError(429, 'Too many failed verification code attempts. Request a new code.');
  }

  const submittedHash = hashOtpCode(emailCode);
  if (!timingSafeHexEqual(submittedHash, userDoc.passwordResetTokenHash)) {
    userDoc.passwordResetAttempts = (userDoc.passwordResetAttempts || 0) + 1;
    await userDoc.save();
    throw new ApiError(401, 'Invalid 6-digit email verification code.');
  }

  const wasInitialSetup = Boolean(userDoc.needsPasswordSetup);
  const requires2FA =
    !wasInitialSetup &&
    Boolean(userDoc.totpSecretEncrypted) &&
    (Boolean(userDoc.twoFactorEnabled) ||
      userDoc.role === ROLES.FOUNDER ||
      userDoc.role === ROLES.PAYOUT);

  if (requires2FA && (!twoFactorCode || !verifyUserTotp({ userDoc, code: twoFactorCode }))) {
    await appendAudit({
      actor: userDoc.toJSON(),
      action: 'PASSWORD_RESET_2FA_FAILED',
      resourceType: 'Session',
      resourceId: userDoc.employeeId,
      metadata: 'Password reset rejected: invalid or missing TOTP 2FA verification code',
      req,
    });
    throw new ApiError(401, '2FA Authenticator code is required and must be valid to update your password.');
  }

  const saltRounds = env.isTest ? 4 : 10;
  userDoc.passwordHash = await bcrypt.hash(newPassword, saltRounds);
  userDoc.needsPasswordSetup = false;
  userDoc.passwordResetTokenHash = '';
  userDoc.passwordResetExpiresAt = null;
  userDoc.passwordResetAttempts = 0;
  userDoc.tokenVersion = Number(userDoc.tokenVersion || 0) + 1;
  await userDoc.save();

  const safeUser = userDoc.toJSON();
  await appendAudit({
    actor: safeUser,
    action: wasInitialSetup ? 'PASSWORD_CREATED' : 'PASSWORD_RESET_COMPLETED',
    resourceType: 'User',
    resourceId: safeUser.id,
    metadata: `${wasInitialSetup ? 'Initial password created' : 'Password reset'} via Email OTP${requires2FA ? ' + 2FA' : ''}; sessions revoked`,
    req,
  });

  await pushNotification({
    recipientRoles: ['FOUNDER'],
    recipientUserIds: [safeUser.id],
    division: safeUser.division || 'ALL',
    category: 'STATUS',
    type: wasInitialSetup ? 'PASSWORD_CREATED' : 'PASSWORD_RESET_COMPLETED',
    title: wasInitialSetup ? 'Employee Password Created' : 'Password Recovery Completed',
    message: `${safeUser.name} (${safeUser.email}) ${
      wasInitialSetup ? 'activated login with a new password' : 'completed password recovery'
    } via Email Code${requires2FA ? ' and 2FA Authenticator' : ''}.`,
    link: '/login',
    emailPriority: 'HIGH',
  });

  return res.json({
    data: { reset: true, created: wasInitialSetup },
    message: wasInitialSetup
      ? 'Password created successfully. Please sign in with your email and password.'
      : 'Password reset successful. Please sign in with your new password.',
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
