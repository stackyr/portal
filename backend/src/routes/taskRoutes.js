import { Router } from 'express';
import { z } from 'zod';
import {
  addTaskComment,
  createTask,
  deleteTask,
  listTasks,
  reviewTask,
  updateTaskStatus,
} from '../controllers/taskController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  requirePermission(PERMISSIONS.WORKSPACE_READ),
  validate({
    query: z.object({
      workspaceId: z.string().max(100).optional(),
    }),
  }),
  listTasks
);

router.post(
  '/',
  requirePermission(
    PERMISSIONS.TASK_MANAGE,
    'Only Admin or Founder can create new tasks.'
  ),
  validate({
    body: z.object({
      workspaceId: z.string().min(1),
      title: z.string().min(2),
      description: z.string().optional().default(''),
      assignedTo: z.string().optional(),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional().default('MEDIUM'),
      status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE']).optional().default('TODO'),
      dueDate: z.string().optional(),
      attachments: z.array(z.string()).optional(),
    }),
  }),
  createTask
);

router.patch(
  '/:id/status',
  requirePermission(PERMISSIONS.TASK_UPDATE),
  validate({
    body: z.object({
      status: z.enum(['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE']),
      note: z.string().optional().default(''),
    }),
  }),
  updateTaskStatus
);

router.post(
  '/:id/review',
  validate({
    body: z.object({
      decision: z.enum(['APPROVED', 'REVISION']),
      comment: z.string().optional().default(''),
    }),
  }),
  reviewTask
);

router.post(
  '/:id/comments',
  requirePermission(PERMISSIONS.WORKSPACE_READ),
  validate({
    body: z.object({
      text: z.string().min(1),
    }),
  }),
  addTaskComment
);

router.delete(
  '/:id',
  requirePermission(PERMISSIONS.TASK_MANAGE, 'Only Admin or Founder can delete tasks.'),
  deleteTask
);

export default router;
