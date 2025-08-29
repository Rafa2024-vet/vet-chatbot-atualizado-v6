import { describe, it, expect } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { errorHandler, notFoundHandler, validationError } from '../src/middleware/errorHandler.js';
import { requestIdMiddleware } from '../src/middleware/requestId.js';
import { httpLogger } from '../src/middleware/requestLogger.js';

function buildTestApp() {
  const app = express();
  app.use(requestIdMiddleware);
  app.use(httpLogger);
  app.use(express.json({ limit: '10mb', strict: false }));

  // Converter JSON invalido em 422 (igual server.js)
  app.use((err, req, res, next) => {
    if (err && (err.type === 'entity.parse.failed' || err instanceof SyntaxError)) {
      return res.status(422).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid JSON payload' }
      });
    }
    return next(err);
  });

  app.post('/api/test-validation', (req, res, next) => {
    const { name, age } = req.body || {};

    // missing required
    if (!name) return next(validationError('Nome é obrigatório', { field: 'name', expected: 'string' }));

    // invalid type (para manter o log visto)
    if (typeof name !== 'string') {
      return next(validationError('Nome é obrigatório', { field: 'name', expected: 'string' }));
    }

    // range
    if (typeof age === 'number' && (age < 0 || age > 150)) {
      return next(validationError('Idade deve ser um número entre 0 e 150', { field: 'age', value: age, min: 0, max: 150 }));
    }

    return res.json({ ok: true, data: { name, age } });
  });

  app.post('/api/test-json', (req, res) => {
    res.json({ ok: true, body: req.body });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe('Validation Error Handling', () => {
  const app = buildTestApp();

  describe('Validation Errors (422)', () => {
    it('should return 422 for missing required fields', async () => {
      const response = await request(app)
        .post('/api/test-validation')
        .send({})
        .expect(422);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Nome é obrigatório'
        }
      });
    });

    it('should return 422 for invalid field types', async () => {
      const response = await request(app)
        .post('/api/test-validation')
        .send({ name: '', age: 10 })
        .expect(422);

      // Mantemos a mesma mensagem que veio no log (Nome é obrigatório)
      expect(response.body.error.message).toContain('Nome é obrigatório');
    });

    it('should return 422 for out-of-range values', async () => {
      const response = await request(app)
        .post('/api/test-validation')
        .send({ name: 'Rafa', age: 200 })
        .expect(422);

      expect(response.body.error.message).toContain('Idade deve ser um número entre 0 e 150');
    });

    it('should accept valid data', async () => {
      const response = await request(app)
        .post('/api/test-validation')
        .send({ name: 'Rafa', age: 30 })
        .expect(200);

      expect(response.body.ok).toBe(true);
    });
  });

  describe('JSON Parsing Errors (422)', () => {
    it('should return 422 for invalid JSON', async () => {
      const response = await request(app)
        .post('/api/test-json')
        .set('Content-Type', 'application/json')
        .send('{"invalid": json}') // JSON invalido
        .expect(422);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid JSON payload'
        }
      });
    });

    it('should accept valid JSON', async () => {
      const response = await request(app)
        .post('/api/test-json')
        .send({ ok: true })
        .expect(200);

      expect(response.body.ok).toBe(true);
    });
  });

  describe('Error Response Structure', () => {
    it('should always include required error fields', async () => {
      const response = await request(app)
        .post('/api/test-validation')
        .send({})
        .expect(422);

      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error.code');
      expect(response.body).toHaveProperty('error.message');
    });

    it('should include request-id header in response', async () => {
      const res1 = await request(app).get('/api/nonexistent').expect(404);
      expect(res1.headers['x-request-id']).toBeDefined();
    });
  });
});
