import { Router } from 'express';
import { z } from 'zod';
import {
  createPayrollDraft,
  deletePayroll,
  disbursePayout,
  listPayrolls,
  transitionPayrollStatus,
} from '../controllers/payrollController.js';
import { authenticate, requireAnyPermission, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get('/', listPayrolls);

router.post(
  '/',
  requirePermission(
    PERMISSIONS.PAYROLL_DRAFT,
    'Only HR or Founder can prepare payroll drafts.'
  ),
  validate({
    body: z.object({
      staffId: z.string().min(1),
      month: z.string().min(3),
      year: z.coerce.number().int().min(2020),
      baseAmount: z.coerce.number().min(0),
      bonuses: z.coerce.number().min(0).optional().default(0),
      appMarginBonus: z.coerce.number().min(0).optional().default(0),
      allowances: z.coerce.number().min(0).optional().default(0),
      deductions: z.coerce.number().min(0).optional().default(0),
      submitForReview: z.boolean().optional().default(false),
    }),
  }),
  createPayrollDraft
);

router.patch(
  '/:id/status',
  validate({
    body: z.object({
      nextStatus: z.enum([
        'FOUNDER_REVIEW',
        'FOUNDER_APPROVED',
        'READY_FOR_PAYOUT',
        'REJECTED',
        'ON_HOLD',
      ]),
      comment: z.string().optional().default(''),
    }),
  }),
  transitionPayrollStatus
);

router.post(
  '/:id/disburse',
  requirePermission(
    PERMISSIONS.PAYOUT_DISBURSE,
    'Permission denied: Only Payout team can mark salaries PAID.'
  ),
  validate({
    body: z.object({
      transactionId: z.string().min(3, 'Unique UTR / Transaction ID is mandatory.'),
      paymentDate: z.string().optional(),
    }),
  }),
  disbursePayout
);

router.delete(
  '/:id',
  requireAnyPermission(
    [PERMISSIONS.PAYROLL_APPROVE, PERMISSIONS.PAYROLL_DRAFT],
    'Only HR or Founder can delete payroll records.'
  ),
  deletePayroll
);

export default router;
