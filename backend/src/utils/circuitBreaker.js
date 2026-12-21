/**
 * Lightweight circuit breaker for upstream LLM provider protection.
 * States: 'closed' -> 'open' -> 'half_open' -> 'closed'
 */
export class CircuitBreaker {
  /**
   * @param {{ failureThreshold?: number, resetTimeoutMs?: number, now?: () => number }} [options]
   */
  constructor({
    failureThreshold = 5,
    resetTimeoutMs = 30000,
    now = () => Date.now(),
  } = {}) {
    this.failureThreshold = Math.max(1, failureThreshold);
    this.resetTimeoutMs = Math.max(1000, resetTimeoutMs);
    this.now = now;

    this.state = 'closed';
    this.consecutiveFailures = 0;
    this.openedAt = null;
    this.lastFailureAt = null;
    this.totalTrips = 0;
  }

  canExecute() {
    if (this.state === 'closed') {
      return true;
    }

    if (this.state === 'open') {
      const elapsed = this.now() - (this.openedAt ?? 0);
      if (elapsed >= this.resetTimeoutMs) {
        this.state = 'half_open';
        return true;
      }
      return false;
    }

    // half_open: allow probe call
    return true;
  }

  recordSuccess() {
    this.consecutiveFailures = 0;
    this.openedAt = null;
    this.state = 'closed';
  }

  recordFailure() {
    this.consecutiveFailures += 1;
    this.lastFailureAt = this.now();

    if (this.state === 'half_open' || this.consecutiveFailures >= this.failureThreshold) {
      if (this.state !== 'open') {
        this.totalTrips += 1;
      }
      this.state = 'open';
      this.openedAt = this.now();
    }
  }

  getRemainingCooldownMs() {
    if (this.state !== 'open' || this.openedAt === null) {
      return 0;
    }
    return Math.max(0, this.resetTimeoutMs - (this.now() - this.openedAt));
  }

  getSnapshot() {
    return {
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      failureThreshold: this.failureThreshold,
      resetTimeoutMs: this.resetTimeoutMs,
      remainingCooldownMs: this.getRemainingCooldownMs(),
      totalTrips: this.totalTrips,
    };
  }

  reset() {
    this.state = 'closed';
    this.consecutiveFailures = 0;
    this.openedAt = null;
    this.lastFailureAt = null;
    this.totalTrips = 0;
  }
}
