import { sendSuccess } from '../utils/apiResponse.js';
import * as defaultBriefService from '../services/brief.service.js';

function getBriefService(req) {
  return req.app.locals.briefService ?? defaultBriefService;
}

export async function createBriefController(req, res, next) {
  try {
    const idempotencyKey = req.get('idempotency-key') || undefined;
    const brief = await getBriefService(req).createBrief(req.body, { idempotencyKey });
    const replayed = Boolean(brief?._replayed);
    if (replayed) {
      const clean = { ...brief };
      delete clean._replayed;
      return sendSuccess(res, clean, 200);
    }
    return sendSuccess(res, brief, 201);
  } catch (error) {
    return next(error);
  }
}

export async function listBriefsController(req, res, next) {
  try {
    const { page, limit, search } = req.query;
    const result = await getBriefService(req).listBriefs({ page, limit, search });
    return sendSuccess(res, result, 200);
  } catch (error) {
    return next(error);
  }
}

export async function getBriefController(req, res, next) {
  try {
    const brief = await getBriefService(req).getBriefById(req.params.id);
    return sendSuccess(res, brief, 200);
  } catch (error) {
    return next(error);
  }
}

export async function updateBriefController(req, res, next) {
  try {
    const expectedUpdatedAt = req.get('if-unmodified-since') || undefined;
    const updated = await getBriefService(req).updateBriefById(req.params.id, req.body, {
      expectedUpdatedAt,
    });
    return sendSuccess(res, updated, 200);
  } catch (error) {
    return next(error);
  }
}

export async function deleteBriefController(req, res, next) {
  try {
    const result = await getBriefService(req).deleteBriefById(req.params.id);
    return sendSuccess(res, result, 200);
  } catch (error) {
    return next(error);
  }
}
