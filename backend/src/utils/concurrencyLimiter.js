import { AppError } from './appError.js';

/**
 * Bounded async concurrency limiter with queue cap and leak-free AbortSignal cleanup.
 * Prevents concurrent users from overwhelming the upstream AI provider.
 */
export class ConcurrencyLimiter {
  /**
   * @param {{ maxConcurrent?: number, maxQueue?: number }} [options]
   */
  constructor({ maxConcurrent = 5, maxQueue = 10 } = {}) {
    this.maxConcurrent = Math.max(1, maxConcurrent);
    this.maxQueue = Math.max(0, maxQueue);
    this.active = 0;
    this.queue = [];
    this.rejectedCount = 0;
  }

  acquire(signal) {
    if (signal?.aborted) {
      return Promise.reject(
        new AppError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED')
      );
    }

    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return Promise.resolve();
    }

    if (this.queue.length >= this.maxQueue) {
      this.rejectedCount += 1;
      return Promise.reject(
        new AppError(
          'The AI analysis service is currently busy. Please try again in a few seconds.',
          503,
          'AI_UNAVAILABLE',
          'Concurrency queue full'
        )
      );
    }

    return new Promise((resolve, reject) => {
      const entry = {
        resolve,
        reject,
        signal: signal || null,
        onAbort: null,
      };

      if (entry.signal) {
        entry.onAbort = () => {
          const idx = this.queue.indexOf(entry);
          if (idx !== -1) {
            this.queue.splice(idx, 1);
          }
          reject(
            new AppError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED')
          );
        };
        entry.signal.addEventListener('abort', entry.onAbort, { once: true });
      }

      this.queue.push(entry);
    });
  }

  release() {
    this.active = Math.max(0, this.active - 1);

    while (this.queue.length > 0 && this.active < this.maxConcurrent) {
      const next = this.queue.shift();
      if (next.onAbort && next.signal) {
        next.signal.removeEventListener('abort', next.onAbort);
      }
      this.active += 1;
      next.resolve();
    }
  }

  async run(task, signal) {
    await this.acquire(signal);
    try {
      return await task();
    } finally {
      this.release();
    }
  }

  getSnapshot() {
    return {
      maxConcurrent: this.maxConcurrent,
      maxQueue: this.maxQueue,
      active: this.active,
      queued: this.queue.length,
      rejectedCount: this.rejectedCount,
    };
  }
}
