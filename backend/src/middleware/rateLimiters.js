// backend/src/middleware/rateLimiters.js
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import pino from 'pino';
import { redisClient } from '../config/redis.js';

const logger = pino();

// Redis opcional
let RedisStore = null;

async function setupRedis() {
  if (!process.env.REDIS_URL) return null;
  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
    return new RedisStore({
      // express-rate-limit v7 usa sendCommand(...args)
      sendCommand: (...args) => redisClient.sendCommand(args)
    });
  } catch (err) {
    logger.warn('Redis not available, using in-memory rate limit. Reason:', err?.message);
    return null;
  }
}

// Replace console.warn with logger.warn in Redis error handling
redisClient.on('error', (e) => {
  logger.warn('Redis error (rate limit):', e?.message);
});

function keyFromReq(req, { allowIPFallback = true } = {}) {
  // 1) tenta Authorization Bearer <jwt>
  const auth = req.headers?.authorization || '';
  const m = auth.match(/^Bearer\s+(.+)/i);
  if (m) {
    try {
      const token = m[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret');
      const sub = decoded?.sub || decoded?.id || decoded?._id || null;
      if (sub) return `jwt:${sub}`;
    } catch {
      // ignore
    }
  }
  // 2) tenta X-User-Id (dev)
  const userId = req.headers['x-user-id'];
  if (userId) return `uid:${userId}`;

  // 3) fallback IP
  return allowIPFallback ? `ip:${req.ip}` : 'ip:unknown';
}

let sharedStore = null;
export async function buildLimiters() {
  if (!sharedStore) {
    sharedStore = await setupRedis();
  }

  const common = {
    standardHeaders: true,
    legacyHeaders: false
  };

  const apiLimiter = rateLimit({
    ...common,
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW || '900000', 10), // default 15 min
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    keyGenerator: (req) => keyFromReq(req),
    skip: (req) => req.ip === '127.0.0.1' && process.env.NODE_ENV !== 'production',
    store: sharedStore || undefined
  });

  const authLimiter = rateLimit({
    ...common,
    windowMs: 10 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => keyFromReq(req, { allowIPFallback: true }),
    skip: (req) => req.ip === '127.0.0.1' && process.env.NODE_ENV !== 'production',
    store: sharedStore || undefined
  });

  const chatLimiter = rateLimit({
    ...common,
    windowMs: 60 * 1000,
    max: 10,
    keyGenerator: (req) => keyFromReq(req),
    skip: (req) => req.ip === '127.0.0.1' && process.env.NODE_ENV !== 'production',
    message: {
      success: false,
      error: {
        message: 'Muitas mensagens de chat. Aguarde um momento.',
        code: 'CHAT_RATE_LIMIT',
        retryAfter: 60
      }
    },
    store: sharedStore || undefined
  });

  return { apiLimiter, authLimiter, chatLimiter };
}
