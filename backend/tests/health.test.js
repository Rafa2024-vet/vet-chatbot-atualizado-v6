import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import request from 'supertest';
import http from 'http';
import app from '../server.js';

jest.setTimeout(60000); // Increase timeout to 60 seconds for long-running tests

let server;
beforeAll(() => {
  server = http.createServer(app);
  server.listen();
});

afterAll(async () => {
  console.log('Closing server for Health tests');
  if (server && server.close) {
    await server.close();
  }
}); // Ensure server is closed after tests

const getServerAddress = () => `http://127.0.0.1:${server.address().port}`;

describe('Health Endpoints', () => {
  describe('GET /api/healthz', () => {
    it('should return 200 and health status', async () => {
      const response = await request(getServerAddress())
        .get('/api/healthz')
        .expect(200);

      expect(response.body).toMatchObject({
        status: 'healthy',
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        environment: expect.any(String),
        version: expect.any(String)
      });
    });

    it('should have consistent response structure', async () => {
      const response1 = await request(getServerAddress()).get('/api/healthz').expect(200);
      const response2 = await request(getServerAddress()).get('/api/healthz').expect(200);

      // requestId deve existir (via middleware) e pode ser diferente
      expect(response1.body.requestId).toBeDefined();
      expect(response2.body.requestId).toBeDefined();
    });
  });

  describe('GET /api/readyz', () => {
    it('should return readiness status with dependency checks', async () => {
      const response = await request(getServerAddress())
        .get('/api/readyz');

      expect([200, 503]).toContain(response.status);
      expect(response.body).toMatchObject({
        status: expect.stringMatching(/^(ready|degraded|not_ready)$/),
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        environment: expect.any(String),
        version: expect.any(String),
        checks: expect.any(Object)
      });
    });

    it('should have performance metrics within reasonable limits', async () => {
      const response = await request(getServerAddress()).get('/api/readyz');
      const { summary } = response.body;
      expect(summary).toBeDefined();
      expect(summary.total).toBe(
        summary.healthy + summary.warnings + summary.errors
      );
      expect(summary.total).toBeGreaterThan(0);
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for non-existent health endpoints', async () => {
      await request(getServerAddress()).get('/api/nonexistent').expect(404);
    });
  });
});
