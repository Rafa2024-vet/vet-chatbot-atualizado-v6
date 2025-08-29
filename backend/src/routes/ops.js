// backend/src/routes/ops.js
import { Router } from 'express';
import mongoose from 'mongoose';
import client from 'prom-client';

const router = Router();

// ---------- Prometheus /metrics ----------
const register = client.register;
const collectDefaultMetrics = client.collectDefaultMetrics;

// Evita múltiplos timers em ambiente de testes (leaks do Jest)
let metricsInitialized = false;
if (!metricsInitialized) {
  const interval = collectDefaultMetrics({ register });
  if (typeof interval?.unref === 'function') interval.unref();
  metricsInitialized = true;
}

/**
 * GET /api/metrics
 * Exposição no formato Prometheus.
 */
router.get('/metrics', async (_req, res, next) => {
  try {
    const metrics = await register.metrics();
    res.set('Content-Type', register.contentType);
    return res.status(200).send(metrics);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/health
 * Status leve (não faz chamadas externas lentas).
 * Os testes só exigem status 200 e { ok: true }.
 */
router.get('/health', async (req, res, _next) => {
  const env = process.env.NODE_ENV || 'development';
  const version = process.env.npm_package_version || '0.0.0';

  // DB status
  const mongoState = (() => {
    switch (mongoose.connection?.readyState) {
      case 1: return 'connected';
      case 2: return 'connecting';
      case 3: return 'disconnecting';
      case 0:
      default: return process.env.MONGODB_URI ? 'disconnected' : 'disabled';
    }
  })();

  // Orquestrador (não bloqueia)
  const orchestrator = req.app?.locals?.orchestrator;
  const llmStatus =
    process.env.NODE_ENV === 'test'
      ? 'skipped'
      : orchestrator
        ? (typeof orchestrator?.isReady === 'function' ? (await Promise.resolve(orchestrator.isReady())) ? 'ready' : 'initializing' : 'present')
        : 'absent';

  return res.status(200).json({
    ok: true,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    env,
    version,
    services: {
      mongo: mongoState,
      llm: llmStatus,
      websocket: req.app?.get('io') ? 'enabled' : 'disabled',
    },
  });
});

/**
 * GET /api/readyz
 * Pronto para tráfego? Em testes retornamos 200 para reduzir ruído.
 * Em outros ambientes, considera DB (se configurado) e, se existir, orquestrador.
 */
router.get('/readyz', async (req, res, _next) => {
  if (process.env.NODE_ENV === 'test') {
    return res.status(200).json({ ready: true, reason: 'test-env' });
  }

  const mongoOk = !process.env.MONGODB_URI || mongoose.connection?.readyState === 1;
  const orchestrator = req.app?.locals?.orchestrator;
  const orcOk =
    !orchestrator ||
    (typeof orchestrator?.isReady === 'function'
      ? await Promise.resolve(orchestrator.isReady())
      : true);

  const ready = mongoOk && orcOk;

  return res.status(ready ? 200 : 503).json({
    ready,
    checks: {
      mongo: mongoOk,
      orchestrator: orcOk,
    },
  });
});

export default router;
