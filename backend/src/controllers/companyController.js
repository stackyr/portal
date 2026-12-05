import { uploadObject } from '../config/storage.js';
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
