import { Router } from 'express';
import { z } from 'zod';
import {
  deleteEmailLog,
  getEmailHubOverview,
  sendDiagnosticTestEmail,
  sendHubEmail,
  updateEmailConfig,
} from '../controllers/emailController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { emailHubLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get(
  '/overview',
  requirePermission(PERMISSIONS.EMAIL_HUB_SEND, 'Access denied to Email Notification Hub.'),
  getEmailHubOverview
);

router.put(
  '/config',
  requirePermission(PERMISSIONS.EMAIL_HUB_CONFIG, 'Only Founder can update email transport settings.'),
  validate({
    body: z.object({
      enabled: z.boolean().optional(),
      provider: z
        .enum(['AUTO_FREE', 'GMAIL_SMTP', 'BREVO_SMTP', 'MAILTRAP_SMTP', 'CUSTOM_SMTP', 'ETHEREAL_FREE'])
        .optional(),
      smtpHost: z.string().max(120).optional(),
      smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
      smtpSecure: z.boolean().optional(),
      smtpUser: z.string().max(150).optional(),
      smtpPassword: z.string().max(200).optional(),
      clearSmtpPassword: z.boolean().optional(),
      fromName: z.string().max(100).optional(),
      fromEmail: z.string().max(150).optional(),
      portalUrl: z.string().max(250).optional(),
      portalAlerts: z.record(z.boolean()).optional(),
    }),
  }),
  updateEmailConfig
);

router.post(
  '/send',
  emailHubLimiter,
  requirePermission(PERMISSIONS.EMAIL_HUB_SEND, 'You do not have permission to send Hub emails.'),
  validate({
    body: z.object({
      audienceMode: z.enum(['ALL_STAFF', 'ROLE', 'DIVISION', 'USERS', 'CUSTOM']).default('ALL_STAFF'),
      targetRoles: z.array(z.string()).optional(),
      targetDivision: z.enum(['ALL', 'WEB', 'APPS']).optional(),
      targetUserIds: z.array(z.string()).optional(),
      customEmails: z.array(z.string().email()).optional(),
      templateKey: z.string().min(1).max(60).optional(),
      subject: z.string().min(3).max(160),
      headline: z.string().max(160).optional(),
      badgeText: z.string().max(40).optional(),
      priority: z.enum(['NORMAL', 'HIGH', 'CRITICAL']).optional(),
      bodyText: z.string().min(5).max(6000),
      ctaLabel: z.string().max(60).optional(),
      ctaPath: z.string().max(200).optional(),
      alsoPushInPortal: z.boolean().optional(),
    }),
  }),
  sendHubEmail
);

router.post(
  '/test',
  emailHubLimiter,
  requirePermission(PERMISSIONS.EMAIL_HUB_CONFIG, 'Only Founder can run email transport diagnostics.'),
  validate({
    body: z.object({
      to: z.string().email().optional(),
    }),
  }),
  sendDiagnosticTestEmail
);

router.delete(
  '/logs/:id',
  requirePermission(PERMISSIONS.EMAIL_HUB_CONFIG, 'Only Founder can delete email delivery logs.'),
  deleteEmailLog
);

export default router;
