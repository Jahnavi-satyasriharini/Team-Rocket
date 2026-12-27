import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { generalRateLimiter } from './middleware/rateLimit.middleware.js';
import { requestContextMiddleware } from './middleware/requestContext.middleware.js';
import analysisRoutes from './routes/analysis.routes.js';
import briefRoutes from './routes/brief.routes.js';
import healthRoutes from './routes/health.routes.js';

export function createApp({ analysisRunner, briefService, corsOrigins } = {}) {
  const app = express();

  const allowedOrigins = corsOrigins ?? env.frontendUrls;

  // Enable proxy trust in production (Render/Railway/Cloud Run) so rate limiting uses real client IP.
  app.set('trust proxy', env.trustProxy);

  if (analysisRunner) {
    app.locals.analysisRunner = analysisRunner;
  }
  if (briefService) {
    app.locals.briefService = briefService;
  }

  app.disable('x-powered-by');
  app.use(requestContextMiddleware);
  app.use(
    helmet({
      hsts: env.isProduction
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (allowedOrigins.includes(normalizedOrigin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Accept',
        'Authorization',
        'X-Request-Id',
        'Idempotency-Key',
        'If-Unmodified-Since',
      ],
      exposedHeaders: ['X-Request-Id'],
      credentials: false,
      maxAge: 600,
    })
  );

  // Skip compression for health probes and small responses (< 1 KB).
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        if (req.path === '/api/health') return false;
        return compression.filter(req, res);
      },
    })
  );

  // Apply rate limiting before JSON parsing so malformed/oversized payloads cannot bypass quota.
  // Health probes are skipped inside generalRateLimiter; CORS preflight OPTIONS respond above.
  app.use('/api', generalRateLimiter);

  // Skip JSON body parsing overhead on bodyless read/delete requests.
  const jsonParser = express.json({ limit: env.limits.requestBodyLimit });
  app.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'DELETE') {
      return next();
    }
    return jsonParser(req, res, next);
  });

  app.use('/api/health', healthRoutes);
  app.use('/api/analyze', analysisRoutes);
  app.use('/api/briefs', briefRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
export default app;
