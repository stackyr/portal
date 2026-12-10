import { Router } from 'express';
import { z } from 'zod';
import {
  createWorkspace,
  deleteWorkspace,
  getWorkspaceById,
  listWorkspaces,
  updateWorkspace,
} from '../controllers/workspaceController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.WORKSPACE_READ), listWorkspaces);
router.get('/:id', requirePermission(PERMISSIONS.WORKSPACE_READ), getWorkspaceById);

router.post(
  '/',
  requirePermission(PERMISSIONS.WORKSPACE_MANAGE),
  validate({
    body: z.object({
      name: z.string().min(2),
      description: z.string().optional().default(''),
      division: z.enum(['WEB', 'APPS']),
      clientOrAppInfo: z.string().optional().default(''),
      teamLeaderId: z.string().optional(),
      memberIds: z.array(z.string()).optional(),
      roleAssignments: z.record(z.string()).optional(),
      startDate: z.string().optional(),
      deadline: z.string().optional(),
    }),
  }),
  createWorkspace
);

router.patch('/:id', updateWorkspace);
router.delete(
  '/:id',
  requirePermission(PERMISSIONS.WORKSPACE_MANAGE, 'Only Admin or Founder can delete workspaces.'),
  deleteWorkspace
);

export default router;
