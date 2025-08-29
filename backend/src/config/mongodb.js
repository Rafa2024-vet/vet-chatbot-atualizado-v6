import mongoose from 'mongoose';
import pino from 'pino';
import { Gauge } from 'prom-client';

const logger = pino();
const depMongo = new Gauge({ name: 'dep_mongo_status', help: '0 = skipped, 1 = ok, -1 = down' });

const connectMongoDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URL, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    logger.info('✅ MongoDB: connected');
    depMongo.set(1);
  } catch (error) {
    logger.error({ error }, 'MongoDB connection error: %s', error?.message || 'unknown');
    depMongo.set(-1);
    throw error;
  }
};

mongoose.connection.on('disconnected', () => {
  logger.warn('📡 MongoDB: disconnected');
  depMongo.set(-1);
});

mongoose.connection.on('reconnected', () => {
  logger.info('🔄 MongoDB: reconnected');
  depMongo.set(1);
});

export { connectMongoDB, depMongo };
