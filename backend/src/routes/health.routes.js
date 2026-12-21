import { Router } from 'express';
import {
  healthCheckController,
  healthDetailsController,
} from '../controllers/health.controller.js';

const router = Router();

router.get('/', healthCheckController);
router.get('/details', healthDetailsController);

export default router;
