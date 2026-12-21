import assert from 'node:assert/strict';
import { connectDatabase, disconnectDatabase, isDatabaseConnected } from '../src/config/database.js';
import { isLlmConfigured } from '../src/config/env.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import {
  createBrief,
  deleteBriefById,
  getBriefById,
  listBriefs,
  updateBriefById,
} from '../src/services/brief.service.js';

/**
 * Live external service verification script for MongoDB Atlas and configured LLM API.
 * Strictly reports BLOCKED (never PASS) when credentials are absent.
 *
 * Run: npm run verify:live
 */

const SAMPLE_REQUEST =
  'Create a modern portfolio website with three sections and finish ASAP.';

async function verifyLiveMongo() {
  if (!process.env.MONGODB_URI) {
    console.log('MONGODB_ATLAS: BLOCKED (MONGODB_URI not configured)');
    return { status: 'BLOCKED' };
  }

  const connected = await connectDatabase();
  if (!connected || !isDatabaseConnected()) {
    console.log('MONGODB_ATLAS: FAIL (unable to connect)');
    return { status: 'FAIL' };
  }

  let createdId = null;
  try {
    const t0 = performance.now();
    const created = await createBrief(
      {
        title: '__verify_live_smoke__',
        originalRequest: SAMPLE_REQUEST,
        summary: 'Smoke test summary',
        confirmed: [],
        unclear: [],
        missing: [],
        clarificationQuestions: [],
        deliverables: [],
        finalBrief: '',
      },
      { idempotencyKey: `verify-live-${Date.now()}` }
    );
    createdId = created.id;
    const fetched = await getBriefById(createdId);
    assert.equal(fetched.originalRequest, SAMPLE_REQUEST);

    const list = await listBriefs({ page: 1, limit: 5, search: '__verify_live_smoke__' });
    assert.ok(list.items.some((item) => item.id === createdId));

    const updated = await updateBriefById(
      createdId,
      { summary: 'Updated smoke summary' },
      { expectedUpdatedAt: fetched.updatedAt }
    );
    assert.equal(updated.summary, 'Updated smoke summary');
    assert.equal(updated.originalRequest, SAMPLE_REQUEST);

    await deleteBriefById(createdId);
    createdId = null;

    const elapsed = Math.round(performance.now() - t0);
    console.log(`MONGODB_ATLAS: PASS (CRUD round-trip completed in ${elapsed}ms)`);
    return { status: 'PASS' };
  } catch (error) {
    console.error(`MONGODB_ATLAS: FAIL (${error?.message})`);
    return { status: 'FAIL' };
  } finally {
    if (createdId) {
      await deleteBriefById(createdId).catch(() => {});
    }
    await disconnectDatabase();
  }
}

async function verifyLiveLlm() {
  if (!isLlmConfigured()) {
    console.log('LIVE_LLM: BLOCKED (LLM_PROVIDER and/or LLM_API_KEY not configured)');
    return { status: 'BLOCKED' };
  }

  try {
    const t0 = performance.now();
    const result = await analyzeRequirements({
      title: 'Portfolio Website',
      requirements: SAMPLE_REQUEST,
    });
    const elapsed = Math.round(performance.now() - t0);

    assert.equal(result.originalRequest, SAMPLE_REQUEST);
    assert.ok(Array.isArray(result.confirmed));
    assert.ok(Array.isArray(result.unclear));
    assert.ok(Array.isArray(result.missing));
    assert.ok(Array.isArray(result.clarificationQuestions));
    assert.ok(Array.isArray(result.deliverables));

    console.log(
      `LIVE_LLM: PASS (${elapsed}ms | confirmed=${result.confirmed.length}, unclear=${result.unclear.length}, missing=${result.missing.length}, questions=${result.clarificationQuestions.length}, deliverables=${result.deliverables.length})`
    );
    return { status: 'PASS' };
  } catch (error) {
    console.error(`LIVE_LLM: FAIL (${error?.message})`);
    return { status: 'FAIL' };
  }
}

async function main() {
  const mongo = await verifyLiveMongo();
  const llm = await verifyLiveLlm();

  if (mongo.status === 'FAIL' || llm.status === 'FAIL') {
    process.exit(1);
  }
}

main();
