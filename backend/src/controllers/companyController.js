import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { getObjectBuffer, uploadObject } from '../config/storage.js';
import { ApiError } from '../middleware/errorHandler.js';
import { CompanySettings } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { ROLES } from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';

export const getPublicConfig = asyncHandler(async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const doc = await CompanySettings.findById('global');
  if (!doc) {
    return res.json({ data: null });
  }
  const s = doc.toJSON();
  return res.json({
    data: {
      companyName: s.companyName,
      brandShortName: s.brandShortName,
      brandTagline: s.brandTagline,
      companyLogo: s.companyLogo,
      currency: s.currency,
      defaultThemeConfig: s.defaultThemeConfig,
      legalAndDocs: s.legalAndDocs,
    },
  });
});

export const getCompanySettings = asyncHandler(async (_req, res) => {
  const doc = await CompanySettings.findById('global');
  if (!doc) throw new ApiError(404, 'Company settings not found.');
  return res.json({ data: doc.toJSON() });
});

export const updateCompanySettings = asyncHandler(async (req, res) => {
  const doc = await CompanySettings.findById('global');
  if (!doc) throw new ApiError(404, 'Company settings not found.');

  const allowedKeys = [
    'companyName',
    'brandShortName',
    'brandTagline',
    'companyLogo',
    'currency',
    'defaultTaxPercent',
    'quotationRates',
    'playConsolePolicy',
    'appFeeDefaults',
    'securityPolicy',
  ];
  for (const key of allowedKeys) {
    if (req.body?.[key] !== undefined) {
      doc[key] = req.body[key];
    }
  }
  await doc.save();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN', 'HR'],
    division: 'ALL',
    category: 'STATUS',
    type: 'COMPANY_SETTINGS_UPDATED',
    title: 'Company Settings Updated',
    message: `${req.user.name} updated global STACKYR branding & policy settings.`,
    link: '/settings/company',
  });

  await appendAudit({
    actor: req.user,
    action: 'COMPANY_SETTINGS_UPDATED',
    resourceType: 'CompanySettings',
    resourceId: 'global',
    metadata: 'Updated STACKYR global policies, branding, and pricing defaults',
    req,
  });

  return res.json({ data: doc.toJSON(), message: 'Company settings updated.' });
});

export const updateCompanyDocument = asyncHandler(async (req, res) => {
  const { docKey } = req.params;
  if (!['about', 'privacy', 'terms', 'discipline'].includes(docKey)) {
    throw new ApiError(400, 'Invalid legal document key.');
  }
  const doc = await CompanySettings.findById('global');
  if (!doc) throw new ApiError(404, 'Company settings not found.');

  const currentDocs = doc.legalAndDocs || {};
  const updatedSection = {
    ...(currentDocs[docKey] || {}),
    ...req.body,
    updatedAt: new Date().toISOString().slice(0, 10),
    updatedBy: `${req.user.name} (${req.user.role})`,
  };

  doc.legalAndDocs = {
    ...currentDocs,
    [docKey]: updatedSection,
  };
  doc.markModified('legalAndDocs');
  await doc.save();

  await appendAudit({
    actor: req.user,
    action: 'COMPANY_DOC_UPDATED',
    resourceType: 'CompanyDocument',
    resourceId: docKey,
    metadata: `Founder updated "${updatedSection.title || docKey}"`,
    req,
  });

  return res.json({ data: updatedSection, message: 'Company document updated.' });
});

export const setCompanyDefaultTheme = asyncHandler(async (req, res) => {
  if (req.user.role !== ROLES.FOUNDER && req.user.role !== ROLES.ADMIN) {
    throw new ApiError(403, 'Only Admin or Founder can set the default organization theme.');
  }
  const doc = await CompanySettings.findById('global');
  if (!doc) throw new ApiError(404, 'Company settings not found.');

  const now = new Date().toISOString();
  doc.defaultThemeConfig = {
    ...(doc.defaultThemeConfig || {}),
    ...req.body,
    updatedBy: `${req.user.name} (${req.user.role})`,
    publishedAt: req.body.publishedAt || now,
    updatedAt: now,
  };
  doc.markModified('defaultThemeConfig');
  await doc.save();

  await appendAudit({
    actor: req.user,
    action: 'COMPANY_DEFAULT_THEME_SET',
    resourceType: 'CompanySettings',
    resourceId: req.body.themeId || 'default',
    metadata: `${req.user.name} (${req.user.role}) set "${req.body.themeId}" as first-time default theme`,
    req,
  });

  return res.json({ data: doc.defaultThemeConfig, message: 'Organization default theme updated.' });
});

export const uploadCompanyLogo = asyncHandler(async (req, res) => {
  if (!req.file?.buffer) {
    throw new ApiError(400, 'Company logo image file is required.');
  }
  const doc = await CompanySettings.findById('global');
  if (!doc) throw new ApiError(404, 'Company settings not found.');

  const uploaded = await uploadObject({
    key: `branding/company-logo_${Date.now()}`,
    buffer: req.file.buffer,
    contentType: req.file.mimetype,
    resourceType: 'image',
  });

  doc.companyLogo = uploaded.url;
  await doc.save();

  await appendAudit({
    actor: req.user,
    action: 'COMPANY_LOGO_UPDATED',
    resourceType: 'CompanySettings',
    resourceId: 'global',
    metadata: `Uploaded company brand logo (${uploaded.driver})`,
    req,
  });

  return res.json({ data: doc.toJSON(), message: 'Company logo uploaded.' });
});

const APP_ICON_SPECS = {
  favicon: { dim: 128, fallback: '/favicon.svg' },
  180: { dim: 180, fallback: '/icons/icon-192.png' },
  192: { dim: 192, fallback: '/icons/icon-192.png' },
  512: { dim: 512, fallback: '/icons/icon-512.png' },
};

const MAX_ICON_BYTES = 5 * 1024 * 1024;

function detectImageMimeFromBuffer(buf, fallback = 'image/png') {
  if (!buf || buf.length < 4) return fallback;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) return 'image/gif';
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) return 'image/x-icon';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  const head = buf.subarray(0, 256).toString('utf8').trimStart();
  if (head.startsWith('<svg') || head.startsWith('<?xml') && head.includes('<svg')) {
    return 'image/svg+xml';
  }
  return fallback;
}

function isPrivateOrReservedIp(ip) {
  const normalized = String(ip || '').toLowerCase();
  if (!normalized) return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  const version = net.isIP(normalized);
  if (version === 4) {
    const parts = normalized.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    return (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe80')
    );
  }
  return true;
}

function buildCloudinarySquareIconUrl(rawUrl, dim) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') return null;
    const marker = '/image/upload/';
    const idx = parsed.pathname.indexOf(marker);
    if (idx === -1) return null;
    const prefix = parsed.pathname.slice(0, idx + marker.length);
    const suffix = parsed.pathname.slice(idx + marker.length);
    if (!suffix) return null;
    parsed.pathname = `${prefix}c_pad,w_${dim},h_${dim},b_transparent,f_png,q_auto/${suffix}`;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchValidatedExternalImage(rawUrl) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS icon URLs are allowed.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Disallowed local hostname.');
  }
  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new Error('Disallowed private IP.');
  }
  const resolved = await dns.lookup(hostname, { all: true });
  if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error('Hostname resolves to a private network address.');
  }

  const response = await fetch(parsed.toString(), {
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) {
    throw new Error(`Upstream image status ${response.status}`);
  }
  const declaredType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (declaredType && !declaredType.startsWith('image/')) {
    throw new Error('Upstream resource is not an image.');
  }
  const contentLength = Number(response.headers.get('content-length') || 0);
  if (contentLength > MAX_ICON_BYTES) {
    throw new Error('Upstream icon exceeds max size.');
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (!buffer.length || buffer.length > MAX_ICON_BYTES) {
    throw new Error('Invalid icon payload size.');
  }
  const contentType = declaredType || detectImageMimeFromBuffer(buffer);
  if (!contentType.startsWith('image/')) {
    throw new Error('Invalid image payload.');
  }
  return { buffer, contentType };
}

export const getWebManifest = asyncHandler(async (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  const doc = await CompanySettings.findById('global').lean();
  const shortName = String(doc?.brandShortName || 'STACKYR').trim() || 'STACKYR';
  const companyName = String(doc?.companyName || 'STACKYR Technologies Pvt. Ltd.').trim();
  const tagline = String(doc?.brandTagline || 'Master Operating System').trim();
  const logoUrl = String(doc?.companyLogo || '').trim();

  const manifestShortName = shortName.toUpperCase().includes('OS')
    ? shortName
    : `${shortName} OS`;
  const manifestName = tagline ? `${shortName} — ${tagline}` : companyName;

  let icons;
  if (logoUrl) {
    const versionHash = crypto.createHash('sha1').update(logoUrl).digest('hex').slice(0, 12);
    icons = [
      {
        src: `/api/v1/company/app-icon/192?v=${versionHash}`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/api/v1/company/app-icon/512?v=${versionHash}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: `/api/v1/company/app-icon/512?v=${versionHash}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ];
  } else {
    icons = [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ];
  }

  return res.json({
    id: '/',
    name: manifestName,
    short_name: manifestShortName,
    description: `Unified Multi-Division Command Surface for ${shortName}`,
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#060913',
    theme_color: '#060913',
    icons,
  });
});

export const getCompanyAppIcon = asyncHandler(async (req, res) => {
  const sizeKey = String(req.params.size || '').trim().toLowerCase();
  const spec = APP_ICON_SPECS[sizeKey];
  if (!spec) {
    throw new ApiError(400, 'Unsupported icon size requested.');
  }

  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader(
    'Cache-Control',
    req.query?.v ? 'public, max-age=86400, immutable' : 'no-cache, must-revalidate'
  );

  const doc = await CompanySettings.findById('global').lean();
  const logoUrl = String(doc?.companyLogo || '').trim();
  if (!logoUrl) {
    return res.redirect(302, spec.fallback);
  }

  try {
    // 1) Inline data:image/... URI
    const dataMatch = logoUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i);
    if (dataMatch) {
      const contentType = dataMatch[1].toLowerCase();
      const buffer = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
      if (buffer.length > 0 && buffer.length <= MAX_ICON_BYTES) {
        if (contentType.includes('svg')) {
          res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
        }
        res.setHeader('Content-Type', contentType);
        return res.send(buffer);
      }
    }

    // 2) Internal branding storage key (local/dev or memory fallback)
    const storagePrefix = '/api/v1/storage/';
    if (logoUrl.startsWith(storagePrefix)) {
      const storageKey = decodeURIComponent(logoUrl.slice(storagePrefix.length))
        .replace(/\\/g, '/')
        .replace(/^\/+/, '');
      if (storageKey.startsWith('branding/') && !storageKey.includes('..')) {
        const stored = await getObjectBuffer(storageKey);
        const contentType =
          stored.contentType && stored.contentType !== 'application/octet-stream'
            ? stored.contentType
            : detectImageMimeFromBuffer(stored.buffer);
        if (contentType.includes('svg')) {
          res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
        }
        res.setHeader('Content-Type', contentType);
        return res.send(stored.buffer);
      }
    }

    // 3) Cloudinary square PNG transform -> fallback to raw HTTPS image
    const cloudinaryPngUrl = buildCloudinarySquareIconUrl(logoUrl, spec.dim);
    if (cloudinaryPngUrl) {
      try {
        const transformed = await fetchValidatedExternalImage(cloudinaryPngUrl);
        res.setHeader('Content-Type', transformed.contentType);
        return res.send(transformed.buffer);
      } catch {
        // Fallback below to raw logoUrl
      }
    }

    const fetched = await fetchValidatedExternalImage(logoUrl);
    if (fetched.contentType.includes('svg')) {
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    }
    res.setHeader('Content-Type', fetched.contentType);
    return res.send(fetched.buffer);
  } catch {
    return res.redirect(302, spec.fallback);
  }
});
