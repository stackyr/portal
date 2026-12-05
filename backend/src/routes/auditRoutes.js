import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

// Append-only: ONLY GET is exposed. No PUT/PATCH/DELETE endpoints exist.
router.get('/', requirePermission(PERMISSIONS.AUDIT_READ), listAuditLogs);

export default router;
