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
  console.log('Closing server for Ops tests');
  if (server && server.close) {
    await server.close();
  }
}); // Ensure server is closed after tests

const getServerAddress = () => `http://127.0.0.1:${server.address().port}`;

describe('Ops routes', () => {
  it('GET /api/health should return ok', async () => {
    const res = await request(getServerAddress()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('ok', true);
  });

  it('GET /api/metrics should return text', async () => {
    const res = await request(getServerAddress()).get('/api/metrics');
    expect(res.status).toBe(200);
    expect(res.type).toMatch(/text\/plain/);
  });
});
