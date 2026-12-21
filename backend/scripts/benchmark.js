import { monitorEventLoopDelay } from 'node:perf_hooks';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import { AppError } from '../src/utils/appError.js';

/**
 * Reproducible local benchmark suite (MOCKED AI + IN-MEMORY brief store).
 * Never confuses mocked latency with real external LLM / MongoDB Atlas latency.
 *
 * Run: npm run benchmark
 */

function pct(values, percentile) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((percentile / 100) * sorted.length));
  return sorted[idx];
}

function createInMemoryBriefService() {
  const store = new Map();
  let seq = 1;

  return {
    async createBrief(payload) {
      const id = new mongoose.Types.ObjectId().toString();
      const now = new Date().toISOString();
      const record = {
        _id: id,
        id,
        title: payload.title ?? `Bench Brief ${seq++}`,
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
    async listBriefs({ page = 1, limit = 10 }) {
      const all = Array.from(store.values()).reverse();
      const start = (page - 1) * limit;
      return {
        items: all.slice(start, start + limit),
        pagination: {
          page,
          limit,
          total: all.length,
          totalPages: Math.max(1, Math.ceil(all.length / limit)),
        },
      };
    },
    async getBriefById(id) {
      const doc = store.get(id);
      if (!doc) throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      return doc;
    },
    async updateBriefById(id, updates) {
      const doc = store.get(id);
      if (!doc) throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      const next = { ...doc, ...updates, updatedAt: new Date().toISOString() };
      store.set(id, next);
      return next;
    },
    async deleteBriefById(id) {
      if (!store.delete(id)) throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      return { id, deleted: true };
    },
  };
}

const SAMPLE_REQ = 'Create a modern portfolio website with three sections and finish ASAP.';
const MOCK_AI_JSON = JSON.stringify({
  summary: 'A portfolio website with three sections is requested.',
  confirmed: [
    {
      id: 'R1',
      title: 'Portfolio website',
      details: 'Explicitly requested.',
      category: 'Website',
      evidence: 'Create a modern portfolio website',
    },
  ],
  unclear: [
    {
      id: 'R2',
      title: 'Modern design',
      details: 'Visual style is subjective.',
      category: 'Design',
      evidence: 'modern',
      reason: 'No concrete style given.',
    },
  ],
  missing: [
    {
      id: 'R3',
      title: 'Colour scheme',
      details: 'Colours not stated.',
      category: 'Design',
      reason: 'No palette provided.',
    },
  ],
  clarificationQuestions: [
    {
      id: 'Q1',
      question: 'What colour scheme do you prefer?',
      context: 'Missing palette.',
      priority: 'High',
      relatedRequirementId: 'R3',
    },
  ],
  deliverables: [
    {
      id: 'D1',
      title: 'Portfolio website',
      description: 'Three-section website.',
      phase: 'Development',
      completed: false,
    },
  ],
});

async function runScenario(baseUrl, label, requestFactory, concurrency, totalReqs) {
  // Warm-up (not recorded)
  for (let i = 0; i < 5; i += 1) {
    const reqInit = requestFactory(i, true);
    await fetch(`${baseUrl}${reqInit.path}`, reqInit.init).then((r) => r.text());
  }

  const histogram = monitorEventLoopDelay({ resolution: 10 });
  histogram.enable();
  const cpuStart = process.cpuUsage();
  const startAll = performance.now();

  const latencies = [];
  let errors = 0;
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const i = nextIdx;
      nextIdx += 1;
      if (i >= totalReqs) break;
      const spec = requestFactory(i, false);
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${spec.path}`, spec.init);
        await res.text();
        if (spec.expectError ? res.status >= 500 : res.status >= 400) {
          errors += 1;
        }
      } catch {
        errors += 1;
      }
      latencies.push(performance.now() - t0);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  const elapsedMs = performance.now() - startAll;
  const cpuDelta = process.cpuUsage(cpuStart);
  histogram.disable();

  const mem = process.memoryUsage();
  const avg = latencies.reduce((a, b) => a + b, 0) / latencies.length;
  const cpuPct = ((cpuDelta.user + cpuDelta.system) / 1000 / Math.max(elapsedMs, 1)) * 100;

  console.log(
    JSON.stringify({
      label,
      concurrency,
      totalReqs,
      avgMs: Number(avg.toFixed(2)),
      p50Ms: Number(pct(latencies, 50).toFixed(2)),
      p95Ms: Number(pct(latencies, 95).toFixed(2)),
      p99Ms: Number(pct(latencies, 99).toFixed(2)),
      rps: Number(((totalReqs / elapsedMs) * 1000).toFixed(1)),
      errorPct: Number(((errors / totalReqs) * 100).toFixed(1)),
      cpuPct: Number(cpuPct.toFixed(1)),
      rssMb: Number((mem.rss / 1048576).toFixed(1)),
      heapMb: Number((mem.heapUsed / 1048576).toFixed(1)),
      elDelayP99Ms: Number((histogram.percentile(99) / 1e6).toFixed(2)),
    })
  );
}

async function main() {
  const briefService = createInMemoryBriefService();
  const seeded = await briefService.createBrief({
    title: 'Seeded Benchmark Brief',
    originalRequest: SAMPLE_REQ,
    summary: 'Seeded brief.',
  });

  const app = createApp({
    briefService,
    analysisRunner: (input, opts) =>
      analyzeRequirements(input, {
        ...opts,
        maxRetries: 0,
        aiClient: async () => MOCK_AI_JSON,
      }),
  });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  console.log('# BriefReady Local Benchmark (MOCKED AI + IN-MEMORY brief store)');
  try {
    const levels = [1, 5, 10, 20, 50];
    for (const c of levels) {
      await runScenario(baseUrl, 'GET /api/health', () => ({ path: '/health' }), c, Math.max(50, c * 2));
    }
    for (const c of [1, 10, 20, 50]) {
      await runScenario(
        baseUrl,
        'POST /api/analyze (400 invalid)',
        () => ({
          path: '/analyze',
          expectError: true,
          init: {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Bad', requirements: '   ' }),
          },
        }),
        c,
        Math.max(40, c * 2)
      );
    }
    for (const c of [1, 5, 10, 20, 50]) {
      await runScenario(
        baseUrl,
        'POST /api/analyze (mocked AI)',
        () => ({
          path: '/analyze',
          init: {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'Portfolio', requirements: SAMPLE_REQ }),
          },
        }),
        c,
        Math.max(40, c * 2)
      );
    }

    await runScenario(
      baseUrl,
      'POST /api/briefs',
      (i) => ({
        path: '/briefs',
        init: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Bench ${i}`,
            originalRequest: SAMPLE_REQ,
            summary: 'Summary',
          }),
        },
      }),
      10,
      40
    );

    await runScenario(baseUrl, 'GET /api/briefs', () => ({ path: '/briefs?page=1&limit=10' }), 20, 60);
    await runScenario(baseUrl, 'GET /api/briefs/:id', () => ({ path: `/briefs/${seeded.id}` }), 20, 60);
    await runScenario(
      baseUrl,
      'PATCH /api/briefs/:id',
      (i) => ({
        path: `/briefs/${seeded.id}`,
        init: {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ summary: `Updated ${i}` }),
        },
      }),
      10,
      40
    );

    const deleteTargets = [];
    for (let i = 0; i < 40; i += 1) {
      const rec = await briefService.createBrief({
        title: `Del ${i}`,
        originalRequest: SAMPLE_REQ,
      });
      deleteTargets.push(rec.id);
    }
    await runScenario(
      baseUrl,
      'DELETE /api/briefs/:id',
      (i, isWarmup) => ({
        path: `/briefs/${isWarmup ? seeded.id : deleteTargets[i]}`,
        expectError: isWarmup,
        init: { method: 'DELETE' },
      }),
      10,
      40
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
