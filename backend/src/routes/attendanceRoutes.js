import { Router } from 'express';
import { checkInOut, listAttendance } from '../controllers/attendanceController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get('/', listAttendance);
router.post('/clock', requirePermission(PERMISSIONS.ATTENDANCE_SELF), checkInOut);

export default router;
