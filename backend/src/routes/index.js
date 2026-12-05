import mongoose from 'mongoose';
import { Router } from 'express';
import { getDatabaseMode } from '../config/db.js';
import { getObjectBuffer, getStorageDriver } from '../config/storage.js';
import { getBootstrapState } from '../controllers/bootstrapController.js';
import { authenticate } from '../middleware/auth.js';
import { ApiError } from '../middleware/errorHandler.js';
import { Document, LibraryItem, User } from '../models/index.js';
import { canAccessDivision, ROLES } from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';
import appsRoutes from './appsRoutes.js';
import approvalsRoutes from './approvalsRoutes.js';
import attendanceRoutes from './attendanceRoutes.js';
import auditRoutes from './auditRoutes.js';
import { authRouter, userPrefsRouter } from './authRoutes.js';
import companyRoutes from './companyRoutes.js';
import employeeRoutes from './employeeRoutes.js';
import emailRoutes from './emailRoutes.js';
import leaveRoutes from './leaveRoutes.js';
import libraryRoutes from './libraryRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import payrollRoutes from './payrollRoutes.js';
import taskRoutes from './taskRoutes.js';
import vaultRoutes from './vaultRoutes.js';
import webRoutes from './webRoutes.js';
import workspaceRoutes from './workspaceRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    data: {
      status: 'ok',
      service: 'stackyr-backend',
      dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      dbMode: getDatabaseMode(),
      storageDriver: getStorageDriver(),
      timestamp: new Date().toISOString(),
    },
  });
});

router.get('/bootstrap/state', authenticate, getBootstrapState);

router.get(
  '/storage/:key',
  authenticate,
  asyncHandler(async (req, res) => {
    const key = decodeURIComponent(req.params.key || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!key || key.includes('..')) {
      throw new ApiError(400, 'Invalid storage key.');
    }

    if (req.user.role !== ROLES.FOUNDER) {
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const [libItem, docItem, ownerAvatar] = await Promise.all([
        LibraryItem.findOne({ 'zipPackage.storageKey': key }).lean(),
        Document.findOne({ 'versions.fileUrl': { $regex: escapedKey } }).lean(),
        User.findOne({ profileImage: { $regex: escapedKey } }).select('_id').lean(),
      ]);

      const authorizedLibrary =
        libItem &&
        canAccessDivision(req.user, libItem.division) &&
        (libItem.isPublished || libItem.authorId === req.user.id || req.user.role === ROLES.ADMIN);

      const authorizedDoc =
        docItem &&
        (req.user.role === ROLES.ADMIN || canAccessDivision(req.user, 'WEB'));

      const authorizedAvatar = Boolean(ownerAvatar) || key.startsWith('branding/');

      if (!authorizedLibrary && !authorizedDoc && !authorizedAvatar) {
        throw new ApiError(403, 'Access denied to this storage object.');
      }
    }

    const { buffer, contentType } = await getObjectBuffer(key);
    res.setHeader('Content-Type', contentType);
    return res.send(buffer);
  })
);

router.use('/auth', authRouter);
router.use('/users', userPrefsRouter);
router.use('/company', companyRoutes);
router.use('/employees', employeeRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/leaves', leaveRoutes);
router.use('/payrolls', payrollRoutes);
router.use('/workspaces', workspaceRoutes);
router.use('/tasks', taskRoutes);
router.use('/approvals', approvalsRoutes);
router.use('/library', libraryRoutes);
router.use('/web', webRoutes);
router.use('/apps', appsRoutes);
router.use('/vault', vaultRoutes);
router.use('/notifications', notificationRoutes);
router.use('/emails', emailRoutes);
router.use('/audit-logs', auditRoutes);

export default router;
