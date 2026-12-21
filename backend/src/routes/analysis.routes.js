import { Router } from 'express';
import { analyzeProjectController } from '../controllers/analysis.controller.js';
import { analyzeRateLimiter } from '../middleware/rateLimit.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { analyzeRequestSchema } from '../validators/analysis.schema.js';

const router = Router();

router.post(
  '/',
  analyzeRateLimiter,
  validate(analyzeRequestSchema, 'body'),
  analyzeProjectController
);

export default router;
