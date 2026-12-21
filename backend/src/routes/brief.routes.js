import { Router } from 'express';
import {
  createBriefController,
  deleteBriefController,
  getBriefController,
  listBriefsController,
  updateBriefController,
} from '../controllers/brief.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  briefIdParamSchema,
  createBriefSchema,
  listBriefsQuerySchema,
  updateBriefSchema,
} from '../validators/brief.schema.js';

const router = Router();

router.post('/', validate(createBriefSchema, 'body'), createBriefController);
router.get('/', validate(listBriefsQuerySchema, 'query'), listBriefsController);
router.get('/:id', validate(briefIdParamSchema, 'params'), getBriefController);
router.patch(
  '/:id',
  validate(briefIdParamSchema, 'params'),
  validate(updateBriefSchema, 'body'),
  updateBriefController
);
router.delete('/:id', validate(briefIdParamSchema, 'params'), deleteBriefController);

export default router;
