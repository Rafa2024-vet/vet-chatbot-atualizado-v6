import { describe, it, expect, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import protect from '../src/middleware/authMiddleware.js';
import { buildLimiters } from '../src/middleware/rateLimiters.js'; // Corrigido para usar buildLimiters diretamente
import { requestIdMiddleware } from '../src/middleware/requestId.js';
import { validateBody } from '../src/middleware/validateBody.js';
import Joi from 'joi';
import Redis from 'ioredis';

jest.mock('ioredis', () => {
  return {
    createClient: jest.fn(() => ({
      connect: jest.fn(),
      on: jest.fn(),
    })),
  };
});

const app = express();
app.use(express.json());

// Middleware setup for testing
app.use(requestIdMiddleware);

const schema = Joi.object({
  name: Joi.string().required(),
  age: Joi.number().min(0).max(150),
});

app.post('/test-auth', protect, (req, res) => {
  res.json({ success: true, user: req.user });
});

app.post('/test-validate', validateBody(schema), (req, res) => {
  res.json({ success: true, data: req.body });
});

buildLimiters().then(({ apiLimiter }) => {
  app.use('/test-rate-limit', apiLimiter, (req, res) => {
    res.json({ success: true });
  });
});

jest.setTimeout(60000); // Increase timeout to 60 seconds for long-running tests

describe('Middleware Tests', () => {
  describe('Request ID Middleware', () => {
    it('should assign a request ID', async () => {
      const response = await request(app).get('/test-validate');
      expect(response.headers['x-request-id']).toBeDefined();
    });
  });

  describe('Validation Middleware', () => {
    it('should validate request body successfully', async () => {
      const response = await request(app)
        .post('/test-validate')
        .send({ name: 'John', age: 30 })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should return validation error for invalid body', async () => {
      const response = await request(app)
        .post('/test-validate')
        .send({ age: 200 })
        .expect(400);

      expect(response.body.error).toBeDefined();
    });
  });

  describe('Rate Limiter Middleware', () => {
    it('should allow requests within the rate limit', async () => {
      const response = await request(app).get('/test-rate-limit').expect(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Auth Middleware', () => {
    it('should return 401 for missing token', async () => {
      const response = await request(app).post('/test-auth').expect(401);
      expect(response.body.message).toContain('Not authorized');
    });
  });
});

afterAll(async () => {
  if (server && server.close) {
    await server.close();
  }
}); // Ensure server is closed after tests
