import { Router } from 'express';
import { z } from 'zod';
import {
  advanceAppReleaseStage,
  approveAppProductionRelease,
  createApp,
  deleteApp,
  deleteAppBonus,
  deleteAppRevenue,
  generateSquadBonus,
  listAppBonuses,
  listAppRevenues,
  listApps,
  listClosedTesting,
  saveAppRevenue,
  toggleChecklistItem,
  updateClosedTestingDay,
} from '../controllers/appsController.js';
import {
  authenticate,
  requireAnyPermission,
  requirePermission,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(authenticate);

// Static sub-routes MUST precede :id routes
router.get('/closed-testing', listClosedTesting);
router.get('/revenues', listAppRevenues);
router.post(
  '/revenues',
  requireAnyPermission(
    [PERMISSIONS.APP_MANAGE, PERMISSIONS.REVENUE_READ],
    'Unauthorized to record app revenue.'
  ),
  validate({
    body: z.object({
      appId: z.string().min(1),
      month: z.string().min(3),
      year: z.coerce.number().int().min(2020),
      admobINR: z.coerce.number().min(0).optional().default(0),
      iapINR: z.coerce.number().min(0).optional().default(0),
      otherRevenueINR: z.coerce.number().min(0).optional().default(0),
      platformFeeRatePercent: z.coerce.number().min(0).optional(),
      customPlatformFeesINR: z.union([z.coerce.number().min(0), z.literal(''), z.null()]).optional(),
      adSpendINR: z.coerce.number().min(0).optional().default(0),
      operationalCostINR: z.coerce.number().min(0).optional().default(0),
      squadCostINR: z.coerce.number().min(0).optional().default(0),
    }),
  }),
  saveAppRevenue
);

router.delete(
  '/revenues/:id',
  requireAnyPermission(
    [PERMISSIONS.APP_MANAGE, PERMISSIONS.REVENUE_READ],
    'Unauthorized to delete app revenue records.'
  ),
  deleteAppRevenue
);

router.get('/bonuses', listAppBonuses);
router.post(
  '/bonuses/generate',
  requirePermission(
    PERMISSIONS.BONUS_CONFIGURE,
    'Only HR or Founder can configure and attach squad bonuses.'
  ),
  validate({
    body: z.object({
      appId: z.string().min(1),
      month: z.string().min(3),
      year: z.coerce.number().int().min(2020),
      minMarginThresholdINR: z.coerce.number().min(0).default(10000),
      bonusType: z.enum(['PERCENT', 'FLAT']).default('PERCENT'),
      bonusValue: z.coerce.number().min(0).default(10),
    }),
  }),
  generateSquadBonus
);

router.delete(
  '/bonuses/:id',
  requirePermission(
    PERMISSIONS.BONUS_CONFIGURE,
    'Only HR or Founder can delete squad bonus records.'
  ),
  deleteAppBonus
);

router.get('/', listApps);
router.post(
  '/',
  requirePermission(PERMISSIONS.APP_MANAGE, 'Unauthorized to create apps.'),
  validate({
    body: z.object({
      workspaceId: z.string().optional(),
      name: z.string().min(2),
      packageName: z.string().min(3),
      description: z.string().optional().default(''),
      platform: z.enum(['Flutter', 'Android', 'React Native', 'iOS']).optional().default('Flutter'),
      version: z.string().optional().default('1.0.0'),
    }),
  }),
  createApp
);

router.patch('/:id/checklists/:stage/:itemId', toggleChecklistItem);

router.patch(
  '/:id/stage',
  validate({
    body: z.object({
      stage: z.enum(['IDEATION_ASO', 'DEVELOPMENT', 'CLOSED_TESTING', 'PLAY_REVIEW', 'LIVE']),
    }),
  }),
  advanceAppReleaseStage
);

router.post(
  '/:id/release-authorize',
  requirePermission(
    PERMISSIONS.RELEASE_APPROVE,
    'Only Founder can authorize production releases.'
  ),
  approveAppProductionRelease
);

router.patch(
  '/:id/closed-testing/day/:dayNumber',
  validate({
    body: z.object({
      activeTesters: z.coerce.number().min(0),
      optedInTesters: z.coerce.number().min(0).optional(),
      note: z.string().optional().default(''),
      status: z.enum(['PENDING', 'COMPLETED']).optional().default('COMPLETED'),
    }),
  }),
  updateClosedTestingDay
);

router.delete(
  '/:id',
  requirePermission(PERMISSIONS.APP_MANAGE, 'Unauthorized to delete apps.'),
  deleteApp
);

export default router;
