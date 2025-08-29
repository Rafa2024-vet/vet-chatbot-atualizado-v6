// backend/src/services/LLMServiceImproved.js
import axios from 'axios';
import { CircuitBreaker } from '../utils/circuitBreaker.js';
import client from 'prom-client';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const LLM_MODEL  = process.env.LLM_MODEL  || 'llama3.2';
const OLLAMA_TIMEOUT_MS = parseInt(process.env.OLLAMA_TIMEOUT_MS || process.env.CHAT_HTTP_TIMEOUT_MS || '30000', 10);

// Prometheus metrics
const registry = client.register;
const llmLatency = new client.Histogram({
  name: 'llm_generate_duration_ms',
  help: 'LLM generation duration in milliseconds',
  labelNames: ['model', 'status'],
  buckets: [50, 100, 250, 500, 1000, 2000, 5000, 10000]
});
const llmErrors = new client.Counter({
  name: 'llm_generate_errors_total',
  help: 'Total LLM generate errors',
  labelNames: ['model', 'reason']
});
try {
  registry.registerMetric(llmLatency);
  registry.registerMetric(llmErrors);
} catch { /* already registered */ }

export class LLMService {
  constructor() {
    this.model = LLM_MODEL;
    this.baseURL = OLLAMA_URL.replace(/\/+$/, '');
    this.available = false;
    this.lastCheck = 0;
    this.stats = {
      totalRequests: 0,
      totalErrors: 0,
      lastError: null,
      lastLatencyMs: 0,
      breaker: null
    };

    this.breaker = new CircuitBreaker({
      failureThreshold: parseInt(process.env.LLM_BREAKER_FAILURES || '5', 10),
      successThreshold: parseInt(process.env.LLM_BREAKER_SUCCESSES || '2', 10),
      timeoutMs: parseInt(process.env.LLM_BREAKER_TIMEOUT_MS || '30000', 10)
    });
  }

  async checkAvailability(force = false) {
    const now = Date.now();
    if (!force && (now - this.lastCheck) < 5000) {
      return this.available;
    }
    this.lastCheck = now;
    try {
      // Verificar modelos disponíveis
      const res = await axios.get(`${this.baseURL}/api/tags`, { timeout: OLLAMA_TIMEOUT_MS });
      const tags = res?.data?.models?.map(m => m.name) || [];
      this.available = tags.some(t => t.startsWith(this.model));
    } catch (err) {
      this.available = false;
      this.stats.lastError = err.message;
    }
    return this.available;
  }

  async generate(prompt) {
    const start = Date.now();
    this.stats.totalRequests += 1;

    const exec = async () => {
      const payload = { model: this.model, prompt, stream: false };
      const res = await axios.post(`${this.baseURL}/api/generate`, payload, { timeout: OLLAMA_TIMEOUT_MS });
      return res.data?.response ?? '';
    };

    const fallback = (err) => {
      this.stats.totalErrors += 1;
      this.stats.lastError = err?.message || String(err);
      llmErrors.inc({ model: this.model, reason: 'breaker_or_error' });
      return 'No momento não consegui gerar uma resposta. Tente novamente em instantes.';
    };

    try {
      const out = await this.breaker.exec(exec, fallback);
      const dur = Date.now() - start;
      this.stats.lastLatencyMs = dur;
      llmLatency.observe({ model: this.model, status: 'ok' }, dur);
      return out;
    } catch (err) {
      const dur = Date.now() - start;
      this.stats.lastLatencyMs = dur;
      this.stats.totalErrors += 1;
      this.stats.lastError = err?.message || String(err);
      llmLatency.observe({ model: this.model, status: 'error' }, dur);
      llmErrors.inc({ model: this.model, reason: 'exception' });
      throw err;
    }
  }

  getStats() {
    return {
      model: this.model,
      baseURL: this.baseURL,
      available: this.available,
      ...this.stats,
      breaker: this.breaker.getSnapshot()
    };
  }
}
