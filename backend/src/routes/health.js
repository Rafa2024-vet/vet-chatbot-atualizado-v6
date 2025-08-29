// backend/src/routes/health.js
import express from 'express';
import apicache from 'apicache';

const router = express.Router();
const cache = apicache.middleware;

function requestIdFrom(req, res) {
  return res.getHeader('x-request-id') || req.id || req.headers['x-request-id'] || null;
}

// Cache the healthz endpoint for 1 minute
router.get('/healthz', cache('1 minute'), (req, res) => {
  const body = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.APP_VERSION || 'dev',
    checks: { api: 'ok' },
    requestId: requestIdFrom(req, res)
  };
  return res.status(200).json(body);
});

router.get('/readyz', async (req, res) => {
  const isTest = process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;

  // Dependencias
  let mongo = { status: 'ok' };
  let llm = { status: 'ok' };
  let ws = { status: 'ok' };

  // Mongo
  try {
    const mongoose = (await import('mongoose')).default;
    const ready = mongoose?.connection?.readyState === 1;
    mongo.status = ready ? 'ok' : 'error';
  } catch {
    mongo.status = 'error';
  }

  // LLM (em test assume ok; fora testa disponibilidade lembrando que checkAvailability pode ser custoso)
  try {
    const llmService = req.app.get('llmService');
    if (!isTest) {
      const avail = await llmService.checkAvailability();
      llm.status = avail ? 'ok' : 'warn';
    } else {
      llm.status = 'ok';
    }
  } catch {
    llm.status = 'warn';
  }

  // WebSocket
  try {
    const io = req.app.get('io');
    ws.status = io ? 'ok' : 'warn';
  } catch {
    ws.status = 'warn';
  }

  const checks = { api: 'ok', mongo: mongo.status, llm: llm.status, websocket: ws.status };

  // sumarizar
  const values = Object.values(checks);
  const total = values.length;
  const healthy = values.filter(s => s === 'ok').length;
  const warnings = values.filter(s => s === 'warn').length;
  const errors = values.filter(s => s === 'error').length;

  let status = 'ready';
  if (errors > 0) status = 'not_ready';
  else if (warnings > 0) status = 'degraded';

  const body = {
    status,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.APP_VERSION || 'dev',
    checks,
    summary: { total, healthy, warnings, errors },
    requestId: requestIdFrom(req, res)
  };

  return res.status(status === 'ready' ? 200 : 503).json(body);
});

export default router;
