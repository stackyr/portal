import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  getCompanyAppIcon,
  getCompanySettings,
  getPublicConfig,
  getWebManifest,
  setCompanyDefaultTheme,
  updateCompanyDocument,
  updateCompanySettings,
  uploadCompanyLogo,
} from '../controllers/companyController.js';
import { ApiError } from '../middleware/errorHandler.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new ApiError(400, 'Only image files are allowed for the company logo.'));
    }
    return cb(null, true);
  },
});

const router = Router();

router.get('/public-config', getPublicConfig);
router.get('/manifest.webmanifest', getWebManifest);
router.get('/app-icon/:size', getCompanyAppIcon);
router.get('/settings', authenticate, getCompanySettings);
router.put(
  '/settings',
  authenticate,
  requirePermission(
    PERMISSIONS.SETTINGS_COMPANY,
    'Only Founder can modify company settings.'
  ),
  validate({
    body: z.object({
      companyName: z.string().min(1).max(160).optional(),
      brandShortName: z.string().min(1).max(40).optional(),
      brandTagline: z.string().max(160).optional(),
      companyLogo: z.string().max(250000).optional(),
      currency: z.string().max(12).optional(),
      defaultTaxPercent: z.coerce.number().min(0).max(100).optional(),
      quotationRates: z
        .object({
          frontendHourINR: z.coerce.number().min(0).optional(),
          backendHourINR: z.coerce.number().min(0).optional(),
          designHourINR: z.coerce.number().min(0).optional(),
          hostingSetupINR: z.coerce.number().min(0).optional(),
          monthlyMaintenanceINR: z.coerce.number().min(0).optional(),
        })
        .optional(),
      playConsolePolicy: z
        .object({
          closedTestingRequiredDays: z.coerce.number().int().min(1).max(90).optional(),
          requiredOptedInTesters: z.coerce.number().int().min(1).max(500).optional(),
          policyReferenceLabel: z.string().max(240).optional(),
        })
        .optional(),
      appFeeDefaults: z
        .object({
          iapServiceFeePercent: z.coerce.number().min(0).max(100).optional(),
          subscriptionServiceFeePercent: z.coerce.number().min(0).max(100).optional(),
          admobPlatformCutPercent: z.coerce.number().min(0).max(100).optional(),
        })
        .optional(),
      securityPolicy: z
        .object({
          vaultAutoLockMinutes: z.coerce.number().int().min(1).max(120).optional(),
          enforce2FAForRoles: z.array(z.enum(['FOUNDER', 'PAYOUT', 'HR', 'ADMIN', 'STAFF'])).optional(),
        })
        .optional(),
    }),
  }),
  updateCompanySettings
);

router.post(
  '/logo',
  authenticate,
  requirePermission(
    PERMISSIONS.SETTINGS_COMPANY,
    'Only Founder can upload the company logo.'
  ),
  logoUpload.single('logo'),
  uploadCompanyLogo
);

router.put(
  '/documents/:docKey',
  authenticate,
  requirePermission(
    PERMISSIONS.SETTINGS_COMPANY,
    'Only Founder can edit company pages and policies.'
  ),
  validate({
    body: z.object({
      title: z.string().min(1).optional(),
      subtitle: z.string().optional(),
      sections: z
        .array(
          z.object({
            id: z.string().min(1),
            heading: z.string().min(1),
            body: z.string().min(1),
          })
        )
        .optional(),
    }),
  }),
  updateCompanyDocument
);

router.put(
  '/default-theme',
  authenticate,
  validate({
    body: z.object({
      themeId: z.string().min(1).max(80),
      customThemeData: z.record(z.unknown()).nullable().optional(),
      appearanceMode: z.enum(['dark', 'light', 'system']).optional(),
      accentColor: z.string().max(32).nullable().optional(),
      backgroundStyle: z.string().max(40).optional(),
      glassIntensity: z.string().max(40).optional(),
      glassBlur: z.string().max(40).optional(),
      borderRadius: z.string().max(40).optional(),
      interfaceDensity: z.string().max(40).optional(),
      typography: z.string().max(40).optional(),
      animationMode: z.string().max(40).optional(),
      badgeStyle: z.string().max(40).optional(),
      badgeColors: z.record(z.string().nullable()).nullable().optional(),
      sidebarTheme: z.string().max(40).optional(),
      sidebarCustomColor: z.string().max(32).nullable().optional(),
      sidebarActiveStyle: z.string().max(40).optional(),
      sidebarGlassOpacity: z.string().max(40).optional(),
      sidebarStyle: z.string().max(40).optional(),
      sidebarPosition: z.enum(['left', 'right']).optional(),
      iconStyle: z.string().max(40).optional(),
      publishedAt: z.string().max(64).optional(),
    }),
  }),
  setCompanyDefaultTheme
);

export default router;
