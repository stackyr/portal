import { Router } from 'express';
import { z } from 'zod';
import { listAuditLogs } from '../controllers/auditController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

// Append-only: ONLY GET is exposed. No PUT/PATCH/DELETE endpoints exist.
router.get(
  '/',
  requirePermission(PERMISSIONS.AUDIT_READ),
  validate({
    query: z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
      action: z.string().max(100).optional(),
      resourceType: z.string().max(100).optional(),
      userId: z.string().max(100).optional(),
    }),
  }),
  listAuditLogs
);

export default router;
