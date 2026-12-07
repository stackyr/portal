import { waitUntil } from '@vercel/functions';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { CompanySettings, EmailLog } from '../models/index.js';
import { decryptSettingSecret } from './vaultCryptoService.js';
import { uid } from '../utils/uid.js';

let cachedEtherealAccount = null;
const testEmailOutbox = [];

export function getTestEmailOutbox() {
  return testEmailOutbox;
}

export function clearTestEmailOutbox() {
  testEmailOutbox.length = 0;
}

export function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeCtaUrl(rawUrl, fallbackBase = env.PORTAL_URL || 'http://localhost:5173') {
  const input = String(rawUrl || '').trim();
  if (!input) return '';
  if (input.startsWith('/')) {
    const base = String(fallbackBase || 'http://localhost:5173').replace(/\/+$/, '');
    return `${base}${input}`;
  }
  try {
    const parsed = new URL(input);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export const EMAIL_TEMPLATES = [
  {
    key: 'EXECUTIVE_ANNOUNCEMENT',
    label: 'Executive Announcement',
    defaultBadge: 'ANNOUNCEMENT',
    defaultSubject: 'Official STACKYR OS Announcement',
  },
  {
    key: 'SECURITY_ADVISORY',
    label: 'Security & Governance Alert',
    defaultBadge: 'SECURITY ALERT',
    defaultSubject: 'Security Advisory — Action Required',
  },
  {
    key: 'PROJECT_RELEASE_UPDATE',
    label: 'Project & Release Milestone',
    defaultBadge: 'DELIVERY UPDATE',
    defaultSubject: 'Division Milestone & Release Update',
  },
  {
    key: 'HR_PAYROLL_NOTICE',
    label: 'People, Payroll & Compliance',
    defaultBadge: 'FINANCE & HR',
    defaultSubject: 'Payroll / HR Governance Notice',
  },
  {
    key: 'CUSTOM_PRO',
    label: 'Custom Executive Dispatch',
    defaultBadge: 'STACKYR DISPATCH',
    defaultSubject: 'STACKYR Workspace Communication',
  },
];

function resolvePresetDefaults(provider, overrides = {}) {
  switch (provider) {
    case 'GMAIL_SMTP':
      return {
        host: overrides.smtpHost || 'smtp.gmail.com',
        port: Number(overrides.smtpPort) || 465,
        secure: overrides.smtpSecure ?? true,
      };
    case 'BREVO_SMTP':
      return {
        host: overrides.smtpHost || 'smtp-relay.brevo.com',
        port: Number(overrides.smtpPort) || 587,
        secure: overrides.smtpSecure ?? false,
      };
    case 'MAILTRAP_SMTP':
      return {
        host: overrides.smtpHost || 'sandbox.smtp.mailtrap.io',
        port: Number(overrides.smtpPort) || 587,
        secure: overrides.smtpSecure ?? false,
      };
    case 'CUSTOM_SMTP':
    default:
      return {
        host: overrides.smtpHost || env.SMTP_HOST || '',
        port: Number(overrides.smtpPort) || env.SMTP_PORT || 587,
        secure: overrides.smtpSecure ?? env.SMTP_SECURE ?? false,
      };
  }
}

export async function getEffectiveEmailConfig() {
  let settingsDoc = null;
  try {
    settingsDoc = await CompanySettings.findById('global').lean();
  } catch {
    settingsDoc = null;
  }

  const dbEmail = settingsDoc?.emailSettings || {};
  const companyName = settingsDoc?.companyName || 'STACKYR Technologies Pvt. Ltd.';
  const companyLogo = settingsDoc?.companyLogo || '';
  const brandShortName = settingsDoc?.brandShortName || 'STACKYR';
  const dbPass = dbEmail.smtpPassEncrypted ? decryptSettingSecret(dbEmail.smtpPassEncrypted) : '';

  const hasDbCredentials = Boolean(dbEmail.smtpUser && dbPass);
  const smtpUser = dbEmail.smtpUser || env.SMTP_USER || '';
  const smtpPass = dbPass || env.SMTP_PASS || '';
  const usingEnvOverrides = !hasDbCredentials && Boolean(env.SMTP_USER && env.SMTP_PASS);

  const requestedProvider =
    usingEnvOverrides && (!dbEmail.provider || dbEmail.provider === 'AUTO_FREE')
      ? env.EMAIL_PROVIDER || 'AUTO_FREE'
      : dbEmail.provider || env.EMAIL_PROVIDER || 'AUTO_FREE';

  const preset = resolvePresetDefaults(
    requestedProvider,
    usingEnvOverrides
      ? {
          smtpHost: env.SMTP_HOST || dbEmail.smtpHost,
          smtpPort: env.SMTP_PORT || dbEmail.smtpPort,
          smtpSecure: env.SMTP_HOST ? env.SMTP_SECURE : dbEmail.smtpSecure,
        }
      : dbEmail
  );

  const hasCustomCredentials = Boolean(preset.host && smtpUser && smtpPass);
  const provider =
    requestedProvider === 'ETHEREAL_FREE'
      ? 'ETHEREAL_FREE'
      : hasCustomCredentials
      ? requestedProvider === 'AUTO_FREE'
        ? preset.host.includes('gmail')
          ? 'GMAIL_SMTP'
          : 'CUSTOM_SMTP'
        : requestedProvider
      : 'ETHEREAL_FREE';

  const portalUrl =
    dbEmail.portalUrl && dbEmail.portalUrl !== 'http://localhost:5173'
      ? dbEmail.portalUrl
      : env.PORTAL_URL || dbEmail.portalUrl || 'http://localhost:5173';

  const defaultAlerts = {
    approvals: true,
    payrollAndPayout: true,
    tasksAndWorkspaces: true,
    leavesAndAttendance: true,
    appsAndReleases: true,
    webAndQuotations: true,
    securityAndAuth: true,
    companyUpdates: true,
  };

  return {
    enabled: (dbEmail.enabled ?? true) && env.EMAIL_ENABLED,
    provider,
    smtpHost: preset.host,
    smtpPort: preset.port,
    smtpSecure: preset.secure,
    smtpUser,
    smtpPass,
    hasSmtpPassword: Boolean(smtpPass),
    fromName: dbEmail.fromName || env.SMTP_FROM_NAME || 'STACKYR Master OS',
    fromEmail:
      (hasDbCredentials ? dbEmail.fromEmail : '') ||
      env.SMTP_FROM_EMAIL ||
      smtpUser ||
      dbEmail.fromEmail ||
      'noreply@stackyr.io',
    portalUrl,
    companyName,
    companyLogo,
    brandShortName,
    portalAlerts: { ...defaultAlerts, ...(dbEmail.portalAlerts || {}) },
  };
}

function resolveEmailLogoUrl(rawLogo = '', portalUrl = '') {
  const clean = String(rawLogo || '').trim();
  if (!clean) return '';
  if (/^https:\/\/res\.cloudinary\.com\//i.test(clean)) {
    const marker = '/image/upload/';
    const idx = clean.indexOf(marker);
    if (idx !== -1) {
      return `${clean.slice(0, idx + marker.length)}c_pad,w_128,h_128,b_transparent,f_png,q_auto/${clean.slice(idx + marker.length)}`;
    }
    return clean;
  }
  if (/^https?:\/\//i.test(clean)) {
    return clean;
  }
  if (clean.startsWith('/api/v1/storage/') && /^https?:\/\//i.test(String(portalUrl || ''))) {
    return `${String(portalUrl).replace(/\/+$/, '')}/api/v1/company/app-icon/192`;
  }
  return '';
}

async function createNodemailerTransport(cfg) {
  if (env.isTest) {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      providerLabel: `${cfg.provider}_TEST`,
      isEthereal: false,
    };
  }

  if (cfg.provider !== 'ETHEREAL_FREE' && cfg.smtpHost && cfg.smtpUser && cfg.smtpPass) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: Number(cfg.smtpPort) || 587,
      secure: Boolean(cfg.smtpSecure),
      auth: {
        user: cfg.smtpUser,
        pass: cfg.smtpPass,
      },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 7000,
    });
    return {
      transporter,
      providerLabel: cfg.provider,
      isEthereal: false,
    };
  }

  // Free zero-config Ethereal SMTP test account for dev/sandbox when real SMTP credentials aren't added yet
  try {
    if (!cachedEtherealAccount) {
      cachedEtherealAccount = await nodemailer.createTestAccount();
    }
    const transporter = nodemailer.createTransport({
      host: cachedEtherealAccount.smtp.host,
      port: cachedEtherealAccount.smtp.port,
      secure: cachedEtherealAccount.smtp.secure,
      auth: {
        user: cachedEtherealAccount.user,
        pass: cachedEtherealAccount.pass,
      },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
    });
    return {
      transporter,
      providerLabel: 'ETHEREAL_FREE',
      isEthereal: true,
    };
  } catch {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      providerLabel: 'LOCAL_SANDBOX_FALLBACK',
      isEthereal: false,
    };
  }
}

export function renderProfessionalEmail({
  companyName = 'STACKYR Technologies Pvt. Ltd.',
  companyLogo = '',
  badgeText = 'NOTIFICATION',
  priority = 'NORMAL',
  headline,
  bodyText = '',
  highlights = [],
  otpCode = '',
  ctaLabel = '',
  ctaUrl = '',
  footerNote = 'Automated transactional notification from STACKYR Master Operating System.',
}) {
  const accentColor =
    priority === 'CRITICAL' ? '#E11D48' : priority === 'HIGH' ? '#D97706' : '#0891B2';
  const badgeBg =
    priority === 'CRITICAL' ? '#FFF1F2' : priority === 'HIGH' ? '#FFFBEB' : '#ECFEFF';
  const badgeBorder =
    priority === 'CRITICAL' ? '#FECDD3' : priority === 'HIGH' ? '#FDE68A' : '#A5F3FC';
  const topStrip =
    priority === 'CRITICAL'
      ? 'linear-gradient(90deg,#E11D48,#F97316)'
      : priority === 'HIGH'
      ? 'linear-gradient(90deg,#D97706,#F59E0B)'
      : 'linear-gradient(90deg,#06B6D4,#4F46E5)';

  const safeCompany = escapeHtml(companyName);
  const safeLogoUrl = /^https?:\/\//i.test(String(companyLogo || '').trim())
    ? escapeHtml(String(companyLogo).trim())
    : '';
  const monogram = escapeHtml((companyName || 'S').trim().charAt(0).toUpperCase());
  const logoMarkup = safeLogoUrl
    ? `<img src="${safeLogoUrl}" alt="${safeCompany}" width="28" height="28" style="display:inline-block;width:28px;height:28px;border-radius:8px;object-fit:cover;vertical-align:middle;margin-right:8px;border:1px solid #E2E8F0;background:#0F172A;" />`
    : `<span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:8px;background:linear-gradient(135deg,#06B6D4,#4F46E5);color:#FFFFFF;font-weight:800;font-size:13px;vertical-align:middle;margin-right:8px;">${monogram}</span>`;
  const safeBadge = escapeHtml(badgeText || 'NOTIFICATION');
  const safeHeadline = escapeHtml(headline || 'STACKYR Notification');
  const safeParagraphs = String(bodyText || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;color:#334155;font-size:15px;line-height:1.68;overflow-wrap:anywhere;word-wrap:break-word;word-break:break-word;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`
    )
    .join('');

  const validHighlights = Array.isArray(highlights) ? highlights.filter((h) => h && h.label) : [];
  const safeHighlights =
    validHighlights.length > 0
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;width:100%;table-layout:fixed;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;border-collapse:separate;border-spacing:0;overflow:hidden;">
          ${validHighlights
            .map((h, idx) => {
              const borderStyle = idx < validHighlights.length - 1 ? 'border-bottom:1px solid #E2E8F0;' : '';
              return `<tr>
                <td valign="top" style="padding:11px 14px;${borderStyle}color:#64748B;font-size:12px;font-weight:600;width:36%;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(h.label)}</td>
                <td valign="top" style="padding:11px 14px;${borderStyle}color:#0F172A;font-size:13px;font-weight:600;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(h.value)}</td>
              </tr>`;
            })
            .join('')}
        </table>`
      : '';

  const otpBlock = otpCode
    ? `<div style="margin:24px 0;padding:20px 16px;text-align:center;background:#F8FAFC;border:1.5px solid #CBD5E1;border-radius:14px;box-sizing:border-box;">
        <div style="font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#64748B;margin-bottom:8px;font-weight:700;">Verification Code</div>
        <div style="font-family:Consolas,'SFMono-Regular','Courier New',monospace;font-size:32px;letter-spacing:6px;font-weight:800;color:#0F172A;">${escapeHtml(otpCode)}</div>
        <div style="font-size:12px;color:#64748B;margin-top:8px;">Valid for 10 minutes. Never share this code with anyone.</div>
      </div>`
    : '';

  const safeCta = sanitizeCtaUrl(ctaUrl);
  const ctaBlock =
    ctaLabel && safeCta
      ? `<div style="margin:24px 0 4px 0;">
          <a href="${escapeHtml(safeCta)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#0F172A;color:#FFFFFF;font-weight:600;font-size:14px;text-decoration:none;letter-spacing:0.2px;max-width:100%;box-sizing:border-box;">
            ${escapeHtml(ctaLabel)} &rarr;
          </a>
        </div>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;width:100%;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#0F172A;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#F1F5F9" style="width:100%;background:#F1F5F9;margin:0;padding:0;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;table-layout:fixed;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;box-shadow:0 6px 24px rgba(15,23,42,0.06);">
          <tr>
            <td style="height:4px;background:${topStrip};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:20px 24px 16px 24px;border-bottom:1px solid #F1F5F9;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;">
                <tr>
                  <td valign="middle" style="overflow-wrap:anywhere;word-break:break-word;padding-right:10px;">
                    ${logoMarkup}
                    <span style="display:inline-block;font-weight:700;font-size:15px;letter-spacing:-0.2px;color:#0F172A;vertical-align:middle;">${safeCompany}</span>
                  </td>
                  <td align="right" valign="middle" style="white-space:nowrap;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:0.7px;text-transform:uppercase;color:${accentColor};border:1px solid ${badgeBorder};background:${badgeBg};">
                      ${safeBadge}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <h1 style="margin:0 0 14px 0;font-size:20px;line-height:1.35;font-weight:700;letter-spacing:-0.3px;color:#0F172A;overflow-wrap:anywhere;word-break:break-word;">${safeHeadline}</h1>
              ${safeParagraphs}
              ${otpBlock}
              ${safeHighlights}
              ${ctaBlock}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background:#F8FAFC;border-top:1px solid #F1F5F9;font-size:11px;line-height:1.6;color:#64748B;overflow-wrap:anywhere;word-break:break-word;">
              <div>${escapeHtml(footerNote)}</div>
              <div style="margin-top:3px;color:#94A3B8;">STACKYR Master OS • Verified Corporate Communication</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textParts = [
    `${companyName} [${badgeText}]`,
    headline,
    '',
    bodyText,
    otpCode ? `Verification Code: ${otpCode} (valid 10 minutes)` : '',
    ...(Array.isArray(highlights) ? highlights.map((h) => `${h.label}: ${h.value}`) : []),
    ctaLabel && safeCta ? `${ctaLabel}: ${safeCta}` : '',
    '',
    footerNote,
  ].filter(Boolean);

  return { html, text: textParts.join('\n') };
}

export async function sendPortalEmail({
  to,
  subject,
  headline,
  badgeText = 'NOTIFICATION',
  templateKey = 'SYSTEM_NOTIFICATION',
  category = 'STATUS',
  priority = 'NORMAL',
  bodyText = '',
  highlights = [],
  otpCode = '',
  ctaLabel = '',
  ctaPath = '',
  ctaUrl = '',
  sentByUser = null,
  metadataSummary = '',
  forceSend = false,
  throwOnError = false,
}) {
  const cfg = await getEffectiveEmailConfig();
  const recipients = Array.from(
    new Set(
      (Array.isArray(to) ? to : [to])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    )
  );

  if (!recipients.length) {
    return null;
  }

  if (!cfg.enabled && !forceSend) {
    const skipped = await EmailLog.create({
      _id: uid('eml'),
      recipients,
      subject,
      templateKey,
      category,
      priority,
      status: 'SKIPPED',
      provider: cfg.provider,
      sentByUserId: sentByUser?.id || 'system',
      sentByName: sentByUser?.name || 'STACKYR OS',
      metadataSummary: metadataSummary || 'Skipped because email dispatch is disabled in Company Settings.',
    });
    return skipped.toJSON();
  }

  const resolvedCtaUrl = ctaUrl || (ctaPath ? `${cfg.portalUrl.replace(/\/+$/, '')}${ctaPath}` : '');
  const resolvedLogoUrl = resolveEmailLogoUrl(cfg.companyLogo, cfg.portalUrl);
  const { html, text } = renderProfessionalEmail({
    companyName: cfg.companyName,
    companyLogo: resolvedLogoUrl,
    badgeText,
    priority,
    headline: headline || subject,
    bodyText,
    highlights,
    otpCode,
    ctaLabel: ctaLabel || (resolvedCtaUrl ? 'Open STACKYR Portal' : ''),
    ctaUrl: resolvedCtaUrl,
  });

  const { transporter, providerLabel, isEthereal } = await createNodemailerTransport(cfg);

  if (env.isTest) {
    testEmailOutbox.unshift({
      recipients,
      subject,
      headline: headline || subject,
      category,
      priority,
      otpCode,
      bodyText,
      html,
      text,
      sentAt: new Date().toISOString(),
    });
    if (testEmailOutbox.length > 50) testEmailOutbox.pop();
  }

  try {
    const info = await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.fromEmail}>`,
      to: recipients.join(', '),
      subject,
      text,
      html,
    });

    const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) || '' : '';
    const status = isEthereal || providerLabel === 'LOCAL_SANDBOX_FALLBACK' ? 'ETHEREAL_PREVIEW' : 'SENT';

    const log = await EmailLog.create({
      _id: uid('eml'),
      recipients,
      subject,
      templateKey,
      category,
      priority,
      status,
      provider: providerLabel,
      messageId: info?.messageId || '',
      previewUrl,
      sentByUserId: sentByUser?.id || 'system',
      sentByName: sentByUser?.name || 'STACKYR OS',
      metadataSummary,
    });

    return log.toJSON();
  } catch (err) {
    const log = await EmailLog.create({
      _id: uid('eml'),
      recipients,
      subject,
      templateKey,
      category,
      priority,
      status: 'FAILED',
      provider: providerLabel,
      error: String(err?.message || 'SMTP delivery failed').slice(0, 280),
      sentByUserId: sentByUser?.id || 'system',
      sentByName: sentByUser?.name || 'STACKYR OS',
      metadataSummary,
    });

    if (throwOnError) {
      throw new Error(`Email delivery failed: ${err?.message || 'Unknown SMTP error'}`);
    }
    return log.toJSON();
  }
}

export function sendPortalEmailInBackground(payload) {
  if (env.isTest) {
    return sendPortalEmail(payload);
  }
  const task = sendPortalEmail(payload).catch(() => null);
  if (env.isVercel) {
    try {
      waitUntil(task);
    } catch {
      // Fallback already guarded with catch
    }
  }
  return Promise.resolve(null);
}

export async function verifySmtpConnection() {
  const cfg = await getEffectiveEmailConfig();
  const { transporter, providerLabel } = await createNodemailerTransport(cfg);
  if (typeof transporter.verify === 'function' && !env.isTest && providerLabel !== 'LOCAL_SANDBOX_FALLBACK') {
    await transporter.verify();
  }
  return { verified: true, provider: providerLabel, fromEmail: cfg.fromEmail };
}
