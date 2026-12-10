import { ApiError } from '../middleware/errorHandler.js';
import { CompanySettings, EmailLog, Notification, User } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import {
  EMAIL_TEMPLATES,
  getEffectiveEmailConfig,
  sendPortalEmail,
  verifySmtpConnection,
} from '../services/emailService.js';
import { encryptSettingSecret } from '../services/vaultCryptoService.js';
import { canAccessDivision, ROLES } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

function sanitizeConfigForClient(cfg) {
  return {
    enabled: Boolean(cfg.enabled),
    provider: cfg.provider,
    smtpHost: cfg.smtpHost || '',
    smtpPort: cfg.smtpPort || 587,
    smtpSecure: Boolean(cfg.smtpSecure),
    smtpUser: cfg.smtpUser || '',
    hasSmtpPassword: Boolean(cfg.hasSmtpPassword),
    fromName: cfg.fromName || 'STACKYR Master OS',
    fromEmail: cfg.fromEmail || '',
    portalUrl: cfg.portalUrl || 'http://localhost:5173',
    portalAlerts: cfg.portalAlerts || {},
  };
}

export const getEmailHubOverview = asyncHandler(async (req, res) => {
  const [cfg, logs] = await Promise.all([
    getEffectiveEmailConfig(),
    EmailLog.find().sort({ createdAt: -1 }).limit(120),
  ]);

  return res.json({
    data: {
      config: req.user.role === ROLES.FOUNDER ? sanitizeConfigForClient(cfg) : { enabled: cfg.enabled, provider: cfg.provider, fromName: cfg.fromName },
      templates: EMAIL_TEMPLATES,
      logs: logs.map((l) => l.toJSON()),
    },
  });
});

export const updateEmailConfig = asyncHandler(async (req, res) => {
  const doc = await CompanySettings.findById('global');
  if (!doc) throw new ApiError(404, 'Company settings not found.');

  const current = doc.emailSettings?.toObject ? doc.emailSettings.toObject() : { ...(doc.emailSettings || {}) };
  const payload = req.body;

  const nextSettings = {
    enabled: payload.enabled ?? current.enabled ?? true,
    provider: payload.provider || current.provider || 'AUTO_FREE',
    smtpHost: payload.smtpHost ?? current.smtpHost ?? '',
    smtpPort: Number(payload.smtpPort || current.smtpPort || 587),
    smtpSecure: payload.smtpSecure ?? current.smtpSecure ?? false,
    smtpUser: payload.smtpUser ?? current.smtpUser ?? '',
    smtpPassEncrypted: current.smtpPassEncrypted || '',
    fromName: payload.fromName ?? current.fromName ?? 'STACKYR Master OS',
    fromEmail: payload.fromEmail ?? current.fromEmail ?? '',
    portalUrl: payload.portalUrl ?? current.portalUrl ?? 'http://localhost:5173',
    portalAlerts: {
      ...(current.portalAlerts || {}),
      ...(payload.portalAlerts || {}),
    },
  };

  if (payload.clearSmtpPassword) {
    nextSettings.smtpPassEncrypted = '';
  } else if (payload.smtpPassword && String(payload.smtpPassword).trim()) {
    nextSettings.smtpPassEncrypted = encryptSettingSecret(String(payload.smtpPassword).trim());
  }

  doc.emailSettings = nextSettings;
  doc.markModified('emailSettings');
  await doc.save();

  await appendAudit({
    actor: req.user,
    action: 'EMAIL_CONFIG_UPDATED',
    resourceType: 'CompanySettings',
    resourceId: 'emailSettings',
    metadata: `Updated portal email transport (${nextSettings.provider}, enabled=${nextSettings.enabled})`,
    req,
  });

  const effective = await getEffectiveEmailConfig();
  return res.json({
    data: sanitizeConfigForClient(effective),
    message: 'Email provider & alert configuration saved securely.',
  });
});

export const sendHubEmail = asyncHandler(async (req, res) => {
  const {
    audienceMode = 'ALL_STAFF',
    targetRoles = [],
    targetDivision = 'ALL',
    targetUserIds = [],
    customEmails = [],
    templateKey = 'EXECUTIVE_ANNOUNCEMENT',
    subject,
    headline,
    badgeText,
    priority = 'NORMAL',
    bodyText,
    ctaLabel = '',
    ctaPath = '',
    alsoPushInPortal = true,
  } = req.body;

  if (audienceMode === 'CUSTOM' && req.user.role !== ROLES.FOUNDER) {
    throw new ApiError(403, 'Only Founder can dispatch emails to external custom addresses.');
  }

  const activeUsers = await User.find({
    status: { $nin: ['SUSPENDED', 'INACTIVE'] },
  }).lean();

  let resolvedUsers = [];
  let resolvedEmails = [];

  if (audienceMode === 'ALL_STAFF') {
    resolvedUsers = activeUsers.filter((u) =>
      req.user.role === ROLES.FOUNDER ? true : canAccessDivision(req.user, u.division)
    );
  } else if (audienceMode === 'ROLE') {
    resolvedUsers = activeUsers.filter(
      (u) =>
        targetRoles.includes(u.role) &&
        (req.user.role === ROLES.FOUNDER || canAccessDivision(req.user, u.division))
    );
  } else if (audienceMode === 'DIVISION') {
    resolvedUsers = activeUsers.filter((u) => canAccessDivision(u, targetDivision));
  } else if (audienceMode === 'USERS') {
    resolvedUsers = activeUsers.filter(
      (u) =>
        targetUserIds.includes(String(u._id)) &&
        (req.user.role === ROLES.FOUNDER || canAccessDivision(req.user, u.division))
    );
  } else if (audienceMode === 'CUSTOM') {
    resolvedEmails = (customEmails || [])
      .map((e) => String(e || '').trim().toLowerCase())
      .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  }

  if (audienceMode !== 'CUSTOM') {
    resolvedEmails = resolvedUsers.map((u) => u.email).filter(Boolean);
  }

  if (!resolvedEmails.length) {
    throw new ApiError(400, 'No valid active recipients matched the selected audience.');
  }

  const preset = EMAIL_TEMPLATES.find((t) => t.key === templateKey) || EMAIL_TEMPLATES[0];
  const resolvedBadge = badgeText || preset.defaultBadge;

  const log = await sendPortalEmail({
    to: resolvedEmails,
    subject,
    headline: headline || subject,
    badgeText: resolvedBadge,
    templateKey: preset.key,
    category: 'ANNOUNCEMENT',
    priority,
    bodyText,
    highlights: [
      { label: 'Dispatched By', value: `${req.user.name} (${req.user.role})` },
      { label: 'Audience Mode', value: audienceMode },
      { label: 'Recipients', value: `${resolvedEmails.length} recipient(s)` },
    ],
    ctaLabel,
    ctaPath,
    sentByUser: req.user,
    metadataSummary: `Email Hub dispatch (${preset.key} -> ${audienceMode})`,
    forceSend: true,
    throwOnError: true,
  });

  if (alsoPushInPortal && resolvedUsers.length > 0) {
    await Notification.create({
      _id: uid('ntf'),
      recipientRoles: targetRoles.length ? targetRoles : ['FOUNDER', 'ADMIN', 'HR', 'PAYOUT', 'STAFF'],
      recipientUserIds: resolvedUsers.map((u) => String(u._id)),
      division: targetDivision || 'ALL',
      category: 'STATUS',
      type: 'EMAIL_HUB_BROADCAST',
      title: headline || subject,
      message: `${req.user.name}: ${String(bodyText || '').slice(0, 180)}`,
      link: ctaPath || '/notifications',
      isRead: false,
      readByUserIds: [],
      createdAt: new Date().toISOString(),
    });
  }

  await appendAudit({
    actor: req.user,
    action: 'EMAIL_HUB_DISPATCHED',
    resourceType: 'EmailLog',
    resourceId: log?.id || 'eml',
    metadata: `Sent "${subject}" (${preset.key}) to ${resolvedEmails.length} recipient(s)`,
    req,
  });

  return res.status(201).json({
    data: log,
    message: `Professional email dispatched to ${resolvedEmails.length} recipient(s).`,
  });
});

export const sendDiagnosticTestEmail = asyncHandler(async (req, res) => {
  const target = (req.body?.to || req.user.email || '').trim().toLowerCase();
  if (!target) {
    throw new ApiError(400, 'Target email address is required.');
  }

  const verified = await verifySmtpConnection();
  const log = await sendPortalEmail({
    to: [target],
    subject: '[STACKYR OS] Free Email Service Diagnostic Test',
    headline: 'STACKYR Email Transport Verified',
    badgeText: 'SYSTEM TEST',
    templateKey: 'SECURITY_ADVISORY',
    category: 'SECURITY',
    priority: 'NORMAL',
    bodyText: `Your STACKYR Master OS email service (${verified.provider}) is online and ready to dispatch portal alerts, password verification codes, and executive broadcasts.`,
    highlights: [
      { label: 'Active Provider', value: verified.provider },
      { label: 'Sender Identity', value: verified.fromEmail },
      { label: 'Tested By', value: `${req.user.name} (${req.user.role})` },
    ],
    ctaLabel: 'Open Email Hub',
    ctaPath: '/email-hub',
    sentByUser: req.user,
    metadataSummary: 'Diagnostic SMTP connection test',
    forceSend: true,
    throwOnError: true,
  });

  return res.json({
    data: log,
    message: `Test email sent via ${verified.provider}.`,
  });
});

export const deleteEmailLog = asyncHandler(async (req, res) => {
  const entry = await EmailLog.findById(req.params.id);
  if (!entry) throw new ApiError(404, 'Email log entry not found.');

  await EmailLog.deleteOne({ _id: entry.id });
  return res.json({ data: { id: entry.id, deleted: true }, message: 'Email log deleted.' });
});
