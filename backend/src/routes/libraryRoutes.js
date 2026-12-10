import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  createLibraryItem,
  deleteLibraryItem,
  downloadLibraryItem,
  getLibraryItemById,
  listLibraryItems,
  reviewLibraryItem,
  togglePublishLibraryItem,
} from '../controllers/libraryController.js';
import {
  authenticate,
  requireAnyPermission,
  requirePermission,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const router = Router();
router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.LIBRARY_READ_AUTHORIZED), listLibraryItems);
router.get('/:id', requirePermission(PERMISSIONS.LIBRARY_READ_AUTHORIZED), getLibraryItemById);
router.get('/:id/download', requirePermission(PERMISSIONS.LIBRARY_READ_AUTHORIZED), downloadLibraryItem);

router.post(
  '/',
  requireAnyPermission(
    [PERMISSIONS.LIBRARY_MANAGE, PERMISSIONS.LIBRARY_SUBMIT],
    'Unauthorized to submit library items.'
  ),
  upload.single('packageZip'),
  validate({
    body: z.object({
      title: z.string().min(2),
      description: z.string().min(2),
      division: z.enum(['WEB', 'APPS']).optional().default('WEB'),
      category: z
        .enum([
          'FRONTEND_UI',
          'BACKEND_API',
          'FULL_PROJECT',
          'MOBILE_FLUTTER',
          'MOBILE_RN',
          'MOBILE_KOTLIN',
        ])
        .optional(),
      techStack: z.union([z.array(z.string()), z.string()]).optional(),
      dependencies: z.union([z.array(z.string()), z.string()]).optional(),
      version: z.string().optional(),
      isPublished: z.union([z.boolean(), z.string()]).optional(),
      packageMode: z.enum(['FOLDER_FILES', 'ZIP_PACKAGE']).optional(),
      files: z.union([z.array(z.any()), z.string()]).optional(),
      zipPackage: z.any().optional(),
      previewType: z.string().optional(),
      envTemplate: z.string().optional(),
      documentation: z.string().optional(),
      code: z.string().optional(),
    }),
  }),
  createLibraryItem
);

router.post(
  '/:id/review',
  requirePermission(
    PERMISSIONS.LIBRARY_PUBLISH,
    'Only Founder or authorized Admin can approve or reject library submissions.'
  ),
  validate({
    body: z.object({
      decision: z.enum(['APPROVED', 'REJECTED']),
      comment: z.string().optional().default(''),
    }),
  }),
  reviewLibraryItem
);

router.patch(
  '/:id/publish',
  requirePermission(
    PERMISSIONS.LIBRARY_PUBLISH,
    'Only Founder or authorized Admin can publish or unpublish library entries.'
  ),
  togglePublishLibraryItem
);

router.delete('/:id', deleteLibraryItem);

export default router;
