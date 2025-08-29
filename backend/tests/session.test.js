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
  console.log('Closing server for Chat Session tests');
  if (server && server.close) {
    await server.close();
  }
}); // Ensure server is closed after tests

const getServerAddress = () => `http://127.0.0.1:${server.address().port}`;

describe('Chat session', () => {
  it('POST /api/chat/session should create a session', async () => {
    const res = await request(getServerAddress()).post('/api/chat/session').send({});
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('sessionId');
  });

  it('POST /api/chat should validate payload', async () => {
    const res = await request(getServerAddress()).post('/api/chat').send({});
    expect(res.status).toBe(400); // Joi retorna 400 via validateBody
    expect(res.body?.error?.code).toBe('VALIDATION_ERROR');
  });

  it('POST /api/chat should work with valid payload', async () => {
    const s = await request(getServerAddress()).post('/api/chat/session').send({});
    const sessionId = s.body?.sessionId;

    const res = await request(getServerAddress()).post('/api/chat').send({
      sessionId,
      message: 'oi'
    });
    expect(res.status).toBe(200);
    expect(res.body?.success).toBe(true);
  });
});
