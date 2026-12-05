import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  createEmployee,
  getEmployeeById,
  listEmployees,
  updateEmployee,
  uploadEmployeeAvatar,
} from '../controllers/employeeController.js';
import { ApiError } from '../middleware/errorHandler.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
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
    body: z
      .object({
        name: z.string().min(2).optional(),
        email: z.string().email().optional(),
        phone: z.string().optional(),
        designation: z.string().optional(),
        division: z.enum(['WEB', 'APPS', 'ALL']).optional(),
        assignedDivisions: z.array(z.string()).optional(),
        status: z.enum(['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'SUSPENDED']).optional(),
        role: z.enum(['FOUNDER', 'PAYOUT', 'HR', 'ADMIN', 'STAFF']).optional(),
        baseSalary: z.coerce.number().min(0).optional(),
        twoFactorEnabled: z.boolean().optional(),
        profileImage: z.string().optional(),
        avatarColor: z.string().optional(),
      })
      .passthrough(),
  }),
  updateEmployee
);
router.post('/:id/avatar', imageUpload.single('avatar'), uploadEmployeeAvatar);

export default router;
