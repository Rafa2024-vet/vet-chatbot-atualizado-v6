// backend/src/utils/circuitBreaker.js
// Circuit Breaker simples com CLOSED -> OPEN -> HALF_OPEN
export class CircuitBreaker {
  constructor({
    failureThreshold = 5,     // falhas consecutivas para abrir
    successThreshold = 2,     // sucessos em HALF_OPEN para fechar
    timeoutMs = 30000         // janela OPEN
  } = {}) {
    this.failureThreshold = failureThreshold;
    this.successThreshold = successThreshold;
    this.timeoutMs = timeoutMs;

    this.state = 'CLOSED';
    this.failures = 0;
    this.successes = 0;
    this.nextAttempt = 0;
  }

  canRequest() {
    if (this.state === 'OPEN') {
      const now = Date.now();
      if (now >= this.nextAttempt) {
        this.state = 'HALF_OPEN';
        return true;
      }
      return false;
    }
    return true;
  }

  recordSuccess() {
    if (this.state === 'HALF_OPEN') {
      this.successes += 1;
      if (this.successes >= this.successThreshold) {
        this.close();
      }
    } else {
      // CLOSED: reset contadores
      this.failures = 0;
      this.successes = 0;
    }
  }

  recordFailure() {
    if (this.state === 'HALF_OPEN') {
      this.open();
      return;
    }
    this.failures += 1;
    if (this.failures >= this.failureThreshold) {
      this.open();
    }
  }

  open() {
    this.state = 'OPEN';
    this.nextAttempt = Date.now() + this.timeoutMs;
    this.successes = 0;
  }

  close() {
    this.state = 'CLOSED';
    this.failures = 0;
    this.successes = 0;
  }

  async exec(fn, fallback) {
    if (!this.canRequest()) {
      if (fallback) return fallback(new Error('CircuitBreaker: OPEN'));
      throw new Error('CircuitBreaker: OPEN');
    }
    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (err) {
      this.recordFailure();
      if (fallback) return fallback(err);
      throw err;
    }
  }

  getSnapshot() {
    return {
      state: this.state,
      failures: this.failures,
      successes: this.successes,
      nextAttemptInMs: Math.max(0, this.nextAttempt - Date.now())
    };
  }
}
