import { Router } from 'express';
import { z } from 'zod';
import { checkInOut, listAttendance } from '../controllers/attendanceController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  validate({
    query: z.object({
      userId: z.string().max(100).optional(),
    }),
  }),
  listAttendance
);
router.post('/clock', requirePermission(PERMISSIONS.ATTENDANCE_SELF), checkInOut);

export default router;
