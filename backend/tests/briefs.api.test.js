import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { AppError } from '../src/utils/appError.js';

function createInMemoryBriefService() {
  const store = new Map();

  return {
    async createBrief(payload) {
      const id = new mongoose.Types.ObjectId().toString();
      const now = new Date().toISOString();
      const record = {
        _id: id,
        id,
        title: payload.title ?? null,
        originalRequest: payload.originalRequest,
        summary: payload.summary ?? '',
        confirmed: payload.confirmed ?? [],
        unclear: payload.unclear ?? [],
        missing: payload.missing ?? [],
        clarificationQuestions: payload.clarificationQuestions ?? [],
        deliverables: payload.deliverables ?? [],
        finalBrief: payload.finalBrief ?? '',
        createdAt: now,
        updatedAt: now,
      };
      store.set(id, record);
      return record;
    },

    async listBriefs({ page = 1, limit = 10, search = '' }) {
      let items = Array.from(store.values()).reverse();
      if (search && search.trim()) {
        const needle = search.trim().toLowerCase();
        items = items.filter((b) => (b.title || '').toLowerCase().includes(needle));
      }
      const total = items.length;
      const start = (page - 1) * limit;
      return {
        items: items.slice(start, start + limit),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    },

    async getBriefById(id) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError('Invalid brief ID format.', 400, 'INVALID_ID');
      }
      const record = store.get(id);
      if (!record) {
        throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      }
      return record;
    },

    async updateBriefById(id, updates) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError('Invalid brief ID format.', 400, 'INVALID_ID');
      }
      const existing = store.get(id);
      if (!existing) {
        throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      }
      const next = { ...existing };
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
        if (Object.prototype.hasOwnProperty.call(updates, field) && updates[field] !== undefined) {
          next[field] = updates[field];
        }
      }
      next.updatedAt = new Date().toISOString();
      store.set(id, next);
      return next;
    },

    async deleteBriefById(id) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        throw new AppError('Invalid brief ID format.', 400, 'INVALID_ID');
      }
      if (!store.has(id)) {
        throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      }
      store.delete(id);
      return { id, deleted: true };
    },
  };
}

const SAMPLE_BRIEF_BODY = {
  title: 'Clinic Booking Portal',
  originalRequest: 'Build a web app for clinic appointment booking with reminders.',
  summary: 'Web app for online clinic appointments.',
  confirmed: [
    {
      id: 'R1',
      title: 'Appointment booking',
      details: 'Patients can book appointments online.',
      category: 'Feature',
      evidence: 'clinic appointment booking',
    },
  ],
  unclear: [
    {
      id: 'R2',
      title: 'Reminders',
      details: 'Reminder channel is unspecified.',
      category: 'Notifications',
      evidence: 'reminders',
      reason: 'SMS vs email is not specified.',
    },
  ],
  missing: [
    {
      id: 'R3',
      title: 'Authentication',
      details: 'User login mechanism not specified.',
      category: 'Security',
      reason: 'No auth requirement provided.',
    },
  ],
  clarificationQuestions: [
    {
      id: 'Q1',
      question: 'Should reminders be sent via SMS or email?',
      context: 'Channel was not defined.',
      priority: 'High',
      relatedRequirementId: 'R2',
    },
  ],
  deliverables: [
    {
      id: 'D1',
      title: 'Booking interface',
      description: 'Patient-facing appointment booking web page.',
      phase: 'Development',
      completed: false,
    },
  ],
  finalBrief: '',
};

describe('Brief CRUD endpoints (/api/briefs)', () => {
  it('saves, lists, retrieves, updates (preserving originalRequest and title), and deletes a brief', async () => {
    const app = createApp({ briefService: createInMemoryBriefService() });

    // Save
    const createRes = await request(app)
      .post('/api/briefs')
      .send(SAMPLE_BRIEF_BODY)
      .expect(201);

    assert.equal(createRes.body.success, true);
    const briefId = createRes.body.data.id;
    assert.ok(briefId);
    assert.equal(createRes.body.data.title, 'Clinic Booking Portal');
    assert.equal(createRes.body.data.originalRequest, SAMPLE_BRIEF_BODY.originalRequest);

    // List with search & pagination
    const listRes = await request(app)
      .get('/api/briefs?page=1&limit=10&search=Clinic')
      .expect(200);
    assert.equal(listRes.body.success, true);
    assert.equal(listRes.body.data.items.length, 1);
    assert.equal(listRes.body.data.pagination.total, 1);

    // Retrieve single
    const getRes = await request(app).get(`/api/briefs/${briefId}`).expect(200);
    assert.equal(getRes.body.data.id, briefId);
    assert.equal(getRes.body.data.confirmed[0].evidence, 'clinic appointment booking');

    // Update summary & deliverable completion without sending title (title must remain intact)
    const updateRes = await request(app)
      .patch(`/api/briefs/${briefId}`)
      .send({
        summary: 'Updated executive summary for clinic portal.',
        deliverables: [
          {
            ...SAMPLE_BRIEF_BODY.deliverables[0],
            completed: true,
          },
        ],
        finalBrief: 'Clinic Booking Portal\n\nApproved final brief text.',
      })
      .expect(200);

    assert.equal(updateRes.body.success, true);
    assert.equal(updateRes.body.data.title, 'Clinic Booking Portal');
    assert.equal(updateRes.body.data.summary, 'Updated executive summary for clinic portal.');
    assert.equal(updateRes.body.data.deliverables[0].completed, true);
    assert.equal(updateRes.body.data.originalRequest, SAMPLE_BRIEF_BODY.originalRequest);

    // Attempting to overwrite originalRequest is rejected by strict schema
    await request(app)
      .patch(`/api/briefs/${briefId}`)
      .send({ originalRequest: 'tampered request' })
      .expect(400);

    // Delete
    const deleteRes = await request(app).delete(`/api/briefs/${briefId}`).expect(200);
    assert.equal(deleteRes.body.success, true);
    assert.equal(deleteRes.body.data.deleted, true);

    // Confirm deleted
    await request(app).get(`/api/briefs/${briefId}`).expect(404);
  });

  it('rejects invalid MongoDB ObjectId with 400 INVALID_ID', async () => {
    const app = createApp({ briefService: createInMemoryBriefService() });

    const res = await request(app).get('/api/briefs/not-a-valid-id').expect(400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'INVALID_ID');
  });

  it('returns 503 DATABASE_UNAVAILABLE when MongoDB is disconnected (real service)', async () => {
    // Use default app with real briefService and disconnected mongoose connection.
    const app = createApp();
    assert.notEqual(mongoose.connection.readyState, 1);

    const listRes = await request(app).get('/api/briefs').expect(503);
    assert.equal(listRes.body.success, false);
    assert.equal(listRes.body.code, 'DATABASE_UNAVAILABLE');

    const createRes = await request(app)
      .post('/api/briefs')
      .send(SAMPLE_BRIEF_BODY)
      .expect(503);
    assert.equal(createRes.body.success, false);
    assert.equal(createRes.body.code, 'DATABASE_UNAVAILABLE');
  });
});
