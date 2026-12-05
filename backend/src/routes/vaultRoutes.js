import { Router } from 'express';
import { z } from 'zod';
import {
  addVaultEntry,
  deleteVaultEntry,
  listVaultMetadata,
  revealVaultSecret,
} from '../controllers/vaultController.js';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { vaultRevealLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const router = Router();
router.use(
  authenticate,
  requirePermission(
    PERMISSIONS.VAULT_UNLOCK,
    'Access Denied: You do not have clearance for the Security Vault.'
  )
);

router.get('/', listVaultMetadata);

router.post(
  '/',
  validate({
    body: z.object({
      division: z.enum(['WEB', 'APPS']).default('WEB'),
      workspaceId: z.string().optional().default(''),
      label: z.string().min(2),
      provider: z.string().min(1),
      environment: z.string().optional().default('Production'),
      usernameOrKeyId: z.string().optional().default(''),
      secretValue: z.string().min(1),
    }),
  }),
  addVaultEntry
);

router.post(
  '/:id/reveal',
  vaultRevealLimiter,
  validate({
    body: z.object({
      totpCode: z.string().regex(/^\d{6}$/, 'Invalid 6-digit TOTP 2FA verification code.'),
    }),
  }),
  revealVaultSecret
);

router.delete('/:id', deleteVaultEntry);

export default router;
