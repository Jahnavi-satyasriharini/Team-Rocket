import mongoose from 'mongoose';
import { env, isMongoConfigured } from './env.js';
import { logger } from '../utils/logger.js';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;
let connectPromise = null;

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connected.');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB reconnected.');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected.');
  });

  mongoose.connection.on('error', (error) => {
    logger.error('MongoDB connection error.', {
      name: error?.name,
      message: error?.message || 'Unknown error',
    });
  });
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseStatus() {
  return {
    configured: isMongoConfigured(),
    connected: isDatabaseConnected(),
    state: READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown',
    pool: {
      maxPoolSize: env.mongo.maxPoolSize,
      minPoolSize: env.mongo.minPoolSize,
    },
  };
}

export async function connectDatabase() {
  if (!isMongoConfigured()) {
    logger.warn(
      'MONGODB_URI is not configured. Brief persistence endpoints (/api/briefs) will return 503 until MongoDB is configured.'
    );
    return false;
  }

  // Reuse an already-connected or in-flight connection promise.
  if (mongoose.connection.readyState === 1) {
    return true;
  }
  if (connectPromise) {
    return connectPromise;
  }

  attachConnectionListeners();

  connectPromise = mongoose
    .connect(env.mongodbUri, {
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 15000,
      connectTimeoutMS: 10000,
      maxPoolSize: env.mongo.maxPoolSize,
      minPoolSize: env.mongo.minPoolSize,
      maxIdleTimeMS: env.mongo.maxIdleTimeMS,
      retryWrites: true,
      bufferCommands: false,
    })
    .then(() => true)
    .catch((error) => {
      logger.error('Failed to connect to MongoDB on startup.', {
        name: error?.name,
        message: error?.message || 'Connection failed',
      });
      return false;
    })
    .finally(() => {
      connectPromise = null;
    });

  return connectPromise;
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
