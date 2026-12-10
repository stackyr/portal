import { Router } from 'express';
import { z } from 'zod';
import { deleteLeaveRequest, listLeaves, reviewLeave, submitLeaveRequest } from '../controllers/leaveController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get('/', listLeaves);

router.post(
  '/',
  requirePermission(PERMISSIONS.LEAVE_REQUEST),
  validate({
    body: z.object({
      leaveType: z.enum(['CASUAL', 'SICK', 'EARNED', 'UNPAID']).default('CASUAL'),
      fromDate: z.string().min(8),
      toDate: z.string().min(8),
      reason: z.string().min(3),
    }),
  }),
  submitLeaveRequest
);

router.patch(
  '/:id/review',
  validate({
    body: z.object({
      decision: z.enum(['APPROVED', 'REJECTED', 'CANCELLED']),
      comment: z.string().optional().default(''),
    }),
  }),
  reviewLeave
);

router.delete('/:id', deleteLeaveRequest);

export default router;
