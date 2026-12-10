import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  createEmployee,
  deleteEmployee,
  getEmployeeById,
  listEmployees,
  updateEmployee,
  uploadEmployeeAvatar,
} from '../controllers/employeeController.js';
import { ApiError } from '../middleware/errorHandler.js';
import { authenticate, requirePermission, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new ApiError(400, 'Only image files are allowed for avatars.'));
    }
    return cb(null, true);
  },
});

const router = Router();
router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.EMPLOYEE_READ), listEmployees);
router.get('/:id', requirePermission(PERMISSIONS.EMPLOYEE_READ), getEmployeeById);

router.post(
  '/',
  requirePermission(
    PERMISSIONS.EMPLOYEE_MANAGE,
    'Permission denied: Only HR or Founder can create employees.'
  ),
  validate({
    body: z.object({
      name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(6).optional(),
      role: z.enum(['FOUNDER', 'PAYOUT', 'HR', 'ADMIN', 'STAFF']).optional(),
      division: z.enum(['WEB', 'APPS', 'ALL']).optional(),
      assignedDivisions: z.array(z.string()).optional(),
      designation: z.string().optional(),
      baseSalary: z.coerce.number().min(0).optional(),
      status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'SUSPENDED']).optional(),
      joinedAt: z.string().optional(),
      phone: z.string().optional(),
      avatarColor: z.string().optional(),
      profileImage: z.string().optional(),
    }),
  }),
  createEmployee
);

router.patch(
  '/:id',
  validate({
    body: z.object({
      name: z.string().min(2).max(120).optional(),
      email: z.string().email().optional(),
      phone: z.string().max(40).optional(),
      designation: z.string().max(120).optional(),
      division: z.enum(['WEB', 'APPS', 'ALL']).optional(),
      assignedDivisions: z.array(z.enum(['WEB', 'APPS', 'ALL'])).optional(),
      status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'SUSPENDED']).optional(),
      role: z.enum(['FOUNDER', 'PAYOUT', 'HR', 'ADMIN', 'STAFF']).optional(),
      permissions: z.array(z.string().max(80)).optional(),
      baseSalary: z.coerce.number().min(0).optional(),
      twoFactorEnabled: z.boolean().optional(),
      profileImage: z
        .string()
        .max(250000, 'Profile image payload exceeds maximum allowed size.')
        .refine(
          (val) =>
            !val ||
            val.startsWith('/api/v1/storage/') ||
            /^https?:\/\//i.test(val) ||
            /^data:image\/(png|jpe?g|webp|svg\+xml)[;,]/i.test(val),
          'Profile image must be a valid image URL or base64 image data URI.'
        )
        .optional(),
    }),
  }),
  updateEmployee
);
router.post('/:id/avatar', imageUpload.single('avatar'), uploadEmployeeAvatar);
router.delete('/:id', requireRole('FOUNDER'), deleteEmployee);

export default router;
