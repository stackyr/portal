import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  addDocumentVersion,
  createClientIntake,
  createDocument,
  createQuotation,
  deleteClientIntake,
  deleteDocument,
  deleteQuotation,
  listClientIntakes,
  listDocuments,
  listQuotations,
  reviewQuotation,
  updateDocumentStatus,
} from '../controllers/webController.js';
import {
  authenticate,
  requireAnyPermission,
  requirePermission,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { PERMISSIONS } from '../utils/permissions.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const router = Router();
router.use(authenticate);

// Client Intakes
router.get('/intakes', listClientIntakes);
router.post(
  '/intakes',
  validate({
    body: z.object({
      clientName: z.string().min(2),
      email: z.string().optional().default(''),
      phone: z.string().optional().default(''),
      businessCategory: z.string().optional().default(''),
      requirements: z.string().min(3),
      referenceWebsites: z.string().optional().default(''),
      features: z.array(z.string()).optional().default([]),
      deadline: z.string().optional().default(''),
      budgetRange: z.string().optional().default(''),
    }),
  }),
  createClientIntake
);

router.delete(
  '/intakes/:id',
  requireAnyPermission(
    [PERMISSIONS.WORKSPACE_MANAGE, PERMISSIONS.QUOTATION_APPROVE],
    'Unauthorized to delete client intakes.'
  ),
  deleteClientIntake
);

// Quotations
router.get('/quotations', listQuotations);
router.post(
  '/quotations',
  requireAnyPermission(
    [PERMISSIONS.QUOTATION_CREATE, PERMISSIONS.QUOTATION_APPROVE],
    'Unauthorized to create quotations.'
  ),
  validate({
    body: z.object({
      workspaceId: z.string().nullable().optional(),
      projectTitle: z.string().min(2),
      clientName: z.string().min(2),
      clientEmail: z.string().optional().default(''),
      items: z
        .array(
          z.object({
            id: z.string().min(1),
            name: z.string().min(1),
            category: z.string().optional().default('GENERAL'),
            quantity: z.coerce.number().min(0),
            unitPrice: z.coerce.number().min(0),
          })
        )
        .min(1),
      discountType: z.enum(['FLAT', 'PERCENT']).optional().default('FLAT'),
      discountValue: z.coerce.number().min(0).optional().default(0),
      taxPercent: z.coerce.number().min(0).optional(),
    }),
  }),
  createQuotation
);

router.patch(
  '/quotations/:id/review',
  requirePermission(
    PERMISSIONS.QUOTATION_APPROVE,
    'Founder or Admin approval is required to approve or reject quotations.'
  ),
  validate({
    body: z.object({
      status: z.enum(['APPROVED', 'REJECTED']),
    }),
  }),
  reviewQuotation
);

router.delete(
  '/quotations/:id',
  requirePermission(
    PERMISSIONS.QUOTATION_APPROVE,
    'Only Founder or Admin can delete quotations.'
  ),
  deleteQuotation
);

// Client Documents
router.get('/documents', listDocuments);
router.post(
  '/documents',
  upload.single('file'),
  validate({
    body: z.object({
      workspaceId: z.string().min(1),
      title: z.string().min(2),
      documentType: z.enum(['SRS', 'NDA', 'CONTRACT', 'DESIGN_SPEC']).optional().default('SRS'),
      figmaUrl: z.string().optional().default(''),
      notes: z.string().optional().default(''),
      fileName: z.string().optional(),
    }),
  }),
  createDocument
);

router.post(
  '/documents/:id/versions',
  upload.single('file'),
  validate({
    body: z.object({
      notes: z.string().optional().default(''),
      fileName: z.string().optional(),
    }),
  }),
  addDocumentVersion
);

router.patch(
  '/documents/:id/status',
  validate({
    body: z.object({
      status: z.enum(['UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED']),
      comment: z.string().optional().default(''),
    }),
  }),
  updateDocumentStatus
);

router.delete(
  '/documents/:id',
  requireAnyPermission(
    [PERMISSIONS.DOCUMENT_REVIEW, PERMISSIONS.WORKSPACE_MANAGE],
    'Only Admin or Founder can delete documents.'
  ),
  deleteDocument
);

export default router;
