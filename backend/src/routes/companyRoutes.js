import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  getCompanySettings,
  getPublicConfig,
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
router.get('/settings', authenticate, getCompanySettings);
router.put(
  '/settings',
  authenticate,
  requirePermission(
    PERMISSIONS.SETTINGS_COMPANY,
    'Only Founder can modify company settings.'
  ),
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

router.put('/default-theme', authenticate, setCompanyDefaultTheme);

export default router;
