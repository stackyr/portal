import { Router } from 'express';
import { getApprovalsQueue } from '../controllers/approvalsController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/queue', getApprovalsQueue);

export default router;
