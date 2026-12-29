import mongoose from 'mongoose';
import { isDatabaseConnected } from '../config/database.js';
import { env } from '../config/env.js';
import { Brief } from '../models/Brief.js';
import { AppError } from '../utils/appError.js';

function ensureDatabaseAvailable() {
  if (!isDatabaseConnected()) {
    throw new AppError(
      'Database service is currently unavailable. Please configure and start MongoDB.',
      503,
      'DATABASE_UNAVAILABLE'
    );
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function assertValidObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid brief ID format.', 400, 'INVALID_ID');
  }
}

function sanitizeBriefOutput(doc) {
  if (!doc) return doc;
  const copy = { ...doc, id: String(doc._id) };
  delete copy.idempotencyKey;
  return copy;
}

export function handleDbError(error) {
  if (error instanceof AppError) {
    throw error;
  }

  if (error?.name === 'CastError') {
    throw new AppError('Invalid brief ID format.', 400, 'INVALID_ID');
  }

  if (error?.name === 'ValidationError') {
    throw new AppError(
      'Brief data failed database validation.',
      400,
      'VALIDATION_ERROR',
      error.message
    );
  }

  if (
    error?.name === 'MongoNetworkError' ||
    error?.name === 'MongoNetworkTimeoutError' ||
    error?.name === 'MongoServerSelectionError' ||
    error?.name === 'MongooseServerSelectionError' ||
    error?.name === 'MongoTimeoutError' ||
    error?.code === 50
  ) {
    throw new AppError(
      'Database service is currently unavailable. Please try again later.',
      503,
      'DATABASE_UNAVAILABLE',
      error.message
    );
  }

  throw error;
}

export async function createBrief(payload, { idempotencyKey } = {}) {
  ensureDatabaseAvailable();
  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim()
      ? idempotencyKey.trim().slice(0, 128)
      : undefined;

  try {
    if (normalizedKey) {
      const existing = await Brief.findOne({ idempotencyKey: normalizedKey })
        .maxTimeMS(env.mongo.queryTimeoutMs)
        .lean();
      if (existing) {
        return { ...sanitizeBriefOutput(existing), _replayed: true };
      }
    }

    const brief = await Brief.create({
      title: payload.title ?? null,
      originalRequest: payload.originalRequest,
      summary: payload.summary ?? '',
      confirmed: payload.confirmed ?? [],
      unclear: payload.unclear ?? [],
      missing: payload.missing ?? [],
      clarificationQuestions: payload.clarificationQuestions ?? [],
      deliverables: payload.deliverables ?? [],
      finalBrief: payload.finalBrief ?? '',
      ...(normalizedKey ? { idempotencyKey: normalizedKey } : {}),
    });
    return brief.toJSON();
  } catch (error) {
    // Handle concurrent duplicate-key race on idempotencyKey gracefully
    if (error?.code === 11000 && normalizedKey) {
      const existing = await Brief.findOne({ idempotencyKey: normalizedKey })
        .maxTimeMS(env.mongo.queryTimeoutMs)
        .lean();
      if (existing) {
        return { ...sanitizeBriefOutput(existing), _replayed: true };
      }
    }
    return handleDbError(error);
  }
}

export async function listBriefs({ page = 1, limit = 10, search = '' }) {
  ensureDatabaseAvailable();
  try {
    const filter = {};
    if (search && search.trim()) {
      filter.title = { $regex: escapeRegex(search.trim()), $options: 'i' };
    }

    const skip = (page - 1) * limit;
    const timeoutMs = env.mongo.queryTimeoutMs;

    const [items, total] = await Promise.all([
      Brief.find(filter)
        .select('-idempotencyKey')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .maxTimeMS(timeoutMs)
        .lean({ virtuals: false }),
      Brief.countDocuments(filter).maxTimeMS(timeoutMs),
    ]);

    return {
      items: items.map(sanitizeBriefOutput),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  } catch (error) {
    return handleDbError(error);
  }
}

export async function getBriefById(id) {
  ensureDatabaseAvailable();
  assertValidObjectId(id);
  try {
    const brief = await Brief.findById(id)
      .select('-idempotencyKey')
      .maxTimeMS(env.mongo.queryTimeoutMs)
      .lean();
    if (!brief) {
      throw new AppError('Brief not found.', 404, 'NOT_FOUND');
    }
    return sanitizeBriefOutput(brief);
  } catch (error) {
    return handleDbError(error);
  }
}

export async function updateBriefById(id, updates, { expectedUpdatedAt } = {}) {
  ensureDatabaseAvailable();
  assertValidObjectId(id);

  // Explicitly construct allowed update fields so originalRequest can never be overwritten.
  const allowedUpdates = {};
  for (const field of [
    'title',
    'summary',
    'confirmed',
    'unclear',
    'missing',
    'clarificationQuestions',
    'deliverables',
    'finalBrief',
  ]) {
    if (
      Object.prototype.hasOwnProperty.call(updates, field) &&
      updates[field] !== undefined
    ) {
      allowedUpdates[field] = updates[field];
    }
  }

  try {
    const filter = { _id: id };
    if (expectedUpdatedAt) {
      const parsedDate = new Date(expectedUpdatedAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        filter.updatedAt = parsedDate;
      }
    }

    const updated = await Brief.findOneAndUpdate(
      filter,
      { $set: allowedUpdates },
      { returnDocument: 'after', runValidators: true }
    )
      .select('-idempotencyKey')
      .maxTimeMS(env.mongo.queryTimeoutMs)
      .lean();

    if (!updated) {
      if (filter.updatedAt) {
        const stillExists = await Brief.exists({ _id: id }).maxTimeMS(env.mongo.queryTimeoutMs);
        if (stillExists) {
          throw new AppError(
            'This brief was modified by another session. Reload it before saving your changes.',
            409,
            'CONFLICT'
          );
        }
      }
      throw new AppError('Brief not found.', 404, 'NOT_FOUND');
    }

    return sanitizeBriefOutput(updated);
  } catch (error) {
    return handleDbError(error);
  }
}

export async function deleteBriefById(id) {
  ensureDatabaseAvailable();
  assertValidObjectId(id);
  try {
    const deleted = await Brief.findByIdAndDelete(id)
      .maxTimeMS(env.mongo.queryTimeoutMs)
      .lean();
    if (!deleted) {
      throw new AppError('Brief not found.', 404, 'NOT_FOUND');
    }
    return { id: String(deleted._id), deleted: true };
  } catch (error) {
    return handleDbError(error);
  }
}
