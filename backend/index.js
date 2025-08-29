/* backend/index.js */
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import mongoose from 'mongoose';
import pino from 'pino';
import pinoHttp from 'pino-http';
import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { createClient } from 'redis';
import rateLimit from 'express-rate-limit';
import { collectDefaultMetrics, Registry, Gauge } from 'prom-client';

import authRoutes from './src/routes/auth.routes.js';
import petRoutes from './src/routes/pet.routes.js';
import chatRoutes from './src/routes/chat.routes.js';
import corsConfig from './src/config/cors.js';
import { jsonErrorHandler } from './src/middleware/jsonErrorHandler.js';
import { helmetConfig, addSecurityHeaders, sanitizeInputMiddleware } from './src/config/security.js';
import { redisClient, depRedis } from './src/config/redis.js';
import { connectMongoDB, depMongo } from './src/config/mongodb.js';
import { register } from './src/config/metrics.js';

const {
  PORT = 5000,
  NODE_ENV = 'development',
  CORS_ORIGINS = 'http://localhost:5173,http://localhost:3000',
  SESSION_SECRET,
  SESSION_MAX_AGE = String(7 * 24 * 60 * 60 * 1000),
  MONGO_URI = 'mongodb://localhost:27017/vetchat',
  REDIS_URL = 'redis://localhost:6379',
  LOG_LEVEL = 'info',
  RATE_LIMIT_WINDOW = String(15 * 60 * 1000),
  RATE_LIMIT_MAX = '100',
  HTTPS = 'false',
} = process.env;

// Validate critical environment variables
const requiredEnvVars = ['SESSION_SECRET', 'MONGO_URI', 'REDIS_URL', 'CORS_ORIGINS'];
requiredEnvVars.forEach((key) => {
  if (!process.env[key]) {
    logger.error(`${key} is required but not set. Please check your .env file.`);
    process.exit(1);
  }
});

if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  logger.error('SESSION_SECRET is missing or too short. Generate one with: openssl rand -hex 32');
  process.exit(1);
}

const isProd = NODE_ENV === 'production';

const logger = pino({ level: LOG_LEVEL });
const httpLogger = pinoHttp({ logger });

logger.info(`SESSION_SECRET loaded: ${SESSION_SECRET ? 'YES' : 'NO'}`);

// Initialize Redis
await redisClient.connect();

// Initialize MongoDB
await connectMongoDB();

// Prometheus metrics endpoint
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// Sessão
const redisStore = new RedisStore({
  client: redisClient,
  prefix: 'sess:',
});

const sessionMiddleware = session({
  store: redisStore,
  secret: SESSION_SECRET,
  name: 'sid',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd && HTTPS === 'true',
    maxAge: Number(SESSION_MAX_AGE) || 7 * 24 * 60 * 60 * 1000,
    domain: isProd ? process.env.COOKIE_DOMAIN : undefined,
  },
});

// Mongo
logger.info('⏳ Conectando ao MongoDB…');
try {
  await mongoose.connect(MONGO_URI, { dbName: 'vetchat' });
  logger.info('✅ MongoDB: ok');
} catch (err) {
  logger.error({ err }, '❌ MongoDB: erro na conexão');
}

// Métricas
const appReady = new Gauge({ name: 'app_ready', help: '0 = not ready, 1 = ready' });
register.registerMetric(appReady);
appReady.set(0);
depMongo.set(mongoose.connection.readyState === 1 ? 1 : -1);
depRedis.set(redisClient.isReady ? 1 : -1);

// App
const app = express();
app.disable('x-powered-by');

app.use(httpLogger);

// Enhanced security headers
app.use(addSecurityHeaders);
app.use(helmet(helmetConfig));

// Use secure CORS configuration
app.use(cors(corsConfig));

app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Handle JSON parsing errors
app.use(jsonErrorHandler());

// Sanitize user input to prevent XSS and injection attacks
app.use(sanitizeInputMiddleware);

const limiter = rateLimit({
  windowMs: Number(RATE_LIMIT_WINDOW),
  max: Number(RATE_LIMIT_MAX),
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Sessão ANTES das rotas
app.use(sessionMiddleware);

// Health/Ready/Metrics + demos de sessão
app.get('/api/healthz', (req, res) =>
  res.json({ status: 'ok', uptime: process.uptime(), version: process.env.npm_package_version || '2.0.0', timestamp: new Date().toISOString() }),
);
app.get('/api/readyz', (req, res) => {
  const mongoOk = mongoose.connection.readyState === 1;
  const redisOk = !!redisClient.isReady;
  const ready = mongoOk && redisOk;
  appReady.set(ready ? 1 : 0);
  depMongo.set(mongoOk ? 1 : -1);
  depRedis.set(redisOk ? 1 : -1);
  res.json({ ready, components: { app: ready ? 'ok' : 'not_ready', mongo: mongoOk ? 'ok' : 'down', redis: redisOk ? 'ok' : 'down' }, timestamp: new Date().toISOString() });
});
app.get('/api/session-demo/hit', (req, res) => {
  req.session.views = (req.session.views || 0) + 1;
  res.json({ message: 'ok', views: req.session.views, sessionId: req.sessionID });
});
app.get('/api/session-demo/destroy', (req, res) => {
  const prev = req.sessionID;
  req.session.destroy(() => res.json({ destroyed: true, previousSessionId: prev }));
});
app.get('/api/whoami', (req, res) =>
  res.json({ ip: req.ip, requestId: req.id || undefined, sessionId: req.sessionID || null, hasSession: !!req.session.user, now: new Date().toISOString() }),
);

// Rotas do produto
app.use('/api/auth', authRoutes);
app.use('/api/pets', petRoutes);
app.use('/api/chat', chatRoutes);

// 404/500
app.use((req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
app.use((err, req, res, _next) => {
  req.log?.error({ err }, 'Unhandled error');
  res.status(err.status || 500).json({ error: err.code || 'INTERNAL_ERROR', message: err.message || 'Erro interno' });
});

const server = app.listen(Number(PORT), () => {
  appReady.set(1);
  logger.info(`HTTP server listening on port ${PORT}`);
});
process.on('SIGINT', graceful);
process.on('SIGTERM', graceful);
function graceful() {
  logger.info('Shutting down…');
  server.close(async () => {
    try {
      await redisClient.quit();
    } catch {}
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  });
}
