import "dotenv/config";
import express from "express";
import cors from "cors";
import analysisRoutes from "./routes/analysisRoutes.js";

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "BriefReady backend is running!",
  });
});

// API routes
app.use("/api", analysisRoutes);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found.",
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`BriefReady backend running on port ${PORT}`);
});
import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env, isLlmConfigured } from './config/env.js';
import { logger } from './utils/logger.js';

let server;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit.');
    process.exit(exitCode || 1);
  }, 10000);
  forceExitTimer.unref?.();

  try {
    if (server) {
      await new Promise((resolve) => {
        server.close(() => resolve());
      });
    }
    await disconnectDatabase();
  } catch (error) {
    logger.error('Error during shutdown.', { message: error?.message });
  } finally {
    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  }
}

process.on('SIGINT', () => shutdown('SIGINT', 0));
process.on('SIGTERM', () => shutdown('SIGTERM', 0));

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  const name = reason instanceof Error ? reason.name : 'UnhandledRejection';
  logger.error('Unhandled promise rejection.', { name, message });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception. Initiating shutdown.', {
    name: error?.name,
    message: error?.message,
  });
  shutdown('uncaughtException', 1);
});

async function startServer() {
  await connectDatabase();

  if (!isLlmConfigured()) {
    logger.warn(
      'LLM provider is not configured (missing LLM_PROVIDER and/or LLM_API_KEY). POST /api/analyze will return 503 AI_UNAVAILABLE until configured.'
    );
  }

  if (env.isProduction) {
    if (!env.frontendUrlConfigured || env.frontendUrls.length === 0) {
      logger.warn(
        'FRONTEND_URL is not configured in production. Browser cross-origin requests will be rejected by CORS.'
      );
    }
    if (env.frontendUrls.some((origin) => origin.startsWith('http://'))) {
      logger.warn(
        'One or more FRONTEND_URL origins use HTTP instead of HTTPS in production.'
      );
    }
    if (env.llm.baseUrl && !env.llm.baseUrl.startsWith('https://')) {
      logger.warn(
        'LLM_BASE_URL does not use HTTPS in production. Requests to it will be blocked to protect API keys.'
      );
    }
  }

  const computedRequestTimeout = Math.min(
    Math.max(env.llm.timeoutMs * (env.llm.maxRetries + 1) + 15000, 35000),
    120000
  );

  server = app.listen(env.port, () => {
    logger.info('BriefReady backend server started.', {
      port: env.port,
      environment: env.nodeEnv,
      trustProxy: env.trustProxy,
      requestTimeoutMs: computedRequestTimeout,
      allowedOrigins: env.frontendUrls,
    });
  });

  // Reverse-proxy-friendly timeouts (Render / ALB / Cloud Run)
  server.requestTimeout = computedRequestTimeout;
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
}

startServer().catch((error) => {
  logger.error('Fatal startup error.', { name: error?.name, message: error?.message });
  process.exit(1);
});
