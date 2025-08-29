import { createClient } from 'redis';
import { Gauge } from 'prom-client';
import pino from 'pino';

const logger = pino();
const depRedis = new Gauge({ name: 'dep_redis_status', help: '0 = skipped, 1 = ok, -1 = down' });

const redisClient = createClient({
  url: process.env.REDIS_URL,
  socket: {
    reconnectStrategy: (retries) => {
      const delay = Math.min(retries * 50, 2000);
      logger.info(`Redis reconnecting... attempt ${retries}, delay ${delay}ms`);
      return delay;
    },
    connectTimeout: 5000,
    lazyConnect: true,
  },
});

redisClient.on('ready', () => {
  logger.info('✅ Redis: ready');
  depRedis.set(1);
});

redisClient.on('connect', () => {
  logger.info('🔌 Redis: connected');
});

redisClient.on('error', (err) => {
  logger.error({ err }, 'Redis error: %s', err?.message || 'unknown');
  depRedis.set(-1);
});

redisClient.on('end', () => {
  logger.warn('📡 Redis: connection ended');
  depRedis.set(-1);
});

redisClient.on('reconnecting', () => {
  logger.info('🔄 Redis: reconnecting...');
  depRedis.set(0);
});

export { redisClient, depRedis };
