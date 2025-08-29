// backend/server.js
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import pino from 'pino';
import pinoHttp from 'pino-http';
import promClient from 'prom-client';

// ───────────────────────────────── Logger
const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport:
    process.env.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: true } }
      : undefined,
});

// ───────────────────────────────── Metrics
const register = new promClient.Registry();
promClient.collectDefaultMetrics({ register });
const gAppReady = new promClient.Gauge({ name: 'app_ready', help: '0 = not ready, 1 = ready' });
const gMongo = new promClient.Gauge({ name: 'dep_mongo_status', help: '0 = skipped, 1 = ok, -1 = down' });
const gRedis = new promClient.Gauge({ name: 'dep_redis_status', help: '0 = skipped, 1 = ok, -1 = down' });
register.registerMetric(gAppReady);
register.registerMetric(gMongo);
register.registerMetric(gRedis);

export function createApp() {
  const app = express();

  // Conf de confiança de proxy (cookies secure em prod atrás de proxy)
  app.set('trust proxy', 1);

  // Logger por request
  app.use(
    pinoHttp({
      logger,
      customLogLevel(req, res, err) {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
    })
  );

  // Segurança e parsing
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'img-src': ["'self'", 'data:'],
          'script-src-attr': ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  const corsOrigins =
    (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  app.use(
    cors({
      origin: corsOrigins,
      credentials: true,
    })
  );

  app.use(express.json({ limit: process.env.JSON_LIMIT || '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Locais para readiness/metrics
  app.locals.ready = false;
  app.locals.mongoStatus = 'down';
  app.locals.redisStatus = 'down';

  // Health / Ready / Metrics — independem de sessão
  app.get('/api/healthz', (req, res) => {
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      version: process.env.npm_package_version || 'dev',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/readyz', (req, res) => {
    res.json({
      ready: Boolean(app.locals.ready),
      components: {
        app: 'ok',
        mongo: app.locals.mongoStatus === 'ok' ? 'ok' : 'down',
        redis: app.locals.redisStatus === 'ok' ? 'ok' : 'down',
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/metrics', async (req, res) => {
    try {
      gAppReady.set(app.locals.ready ? 1 : 0);
      gMongo.set(app.locals.mongoStatus === 'ok' ? 1 : app.locals.mongoStatus === 'down' ? -1 : 0);
      gRedis.set(app.locals.redisStatus === 'ok' ? 1 : app.locals.redisStatus === 'down' ? -1 : 0);

      res.setHeader('Content-Type', register.contentType);
      res.send(await register.metrics());
    } catch (e) {
      req.log?.error(e, 'metrics error');
      res.status(500).end();
    }
  });

  return app;
}

/**
 * Registra as ROTAS que dependem de sessão (deve ser chamado APÓS app.use(session(...))).
 */
export function mountRoutes(app) {
  // whoami — não exige autenticação, mas lê a sessão se houver
  app.get('/api/whoami', (req, res) => {
    res.json({
      ip: req.ip,
      requestId: req.id || undefined,
      sessionId: req.sessionID || null,
      hasSession: Boolean(req.session),
      now: new Date().toISOString(),
    });
  });

  // session-demo
  app.get('/api/session-demo/hit', (req, res) => {
    if (!req.session) {
      return res.status(500).json({
        error: 'SESSION_NOT_CONFIGURED',
        message:
          'A sessão não está habilitada antes desta rota. Garanta que express-session seja montado antes das rotas.',
      });
    }
    req.session.views = (req.session.views || 0) + 1;
    res.json({ message: 'ok', views: req.session.views, sessionId: req.sessionID });
  });

  app.get('/api/session-demo/destroy', (req, res) => {
    if (!req.session) {
      return res.status(500).json({
        error: 'SESSION_NOT_CONFIGURED',
        message: 'A sessão não está habilitada antes desta rota.',
      });
    }
    const prev = req.sessionID;
    req.session.destroy((err) => {
      if (err) return res.status(500).json({ error: 'SESSION_DESTROY_FAILED' });
      res.json({ destroyed: true, previousSessionId: prev });
    });
  });

  // Aqui você pode importar e montar seus demais routers:
  // import authRouter from './src/routes/auth.routes.js';
  // import petRouter from './src/routes/pet.routes.js';
  // app.use('/api/auth', authRouter);
  // app.use('/api/pets', petRouter);
}

export default { createApp, mountRoutes };
