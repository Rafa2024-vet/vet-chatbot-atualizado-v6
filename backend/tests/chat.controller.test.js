import { describe, it, expect, jest } from '@jest/globals';
import request from 'supertest';
import http from 'http';
import app from '../server.js';
import ChatService from '../src/services/ChatService.js';

jest.mock('../src/services/ChatService.js', () => {
  return {
    someMethod: jest.fn(),
  };
});

jest.setTimeout(60000); // Increase timeout to 60 seconds for long-running tests

let server;
beforeAll(() => {
  server = http.createServer(app);
  server.listen();
});

afterAll(async () => {
  console.log('Closing server for Chat Controller tests');
  if (server && server.close) {
    await server.close();
  }
}); // Ensure server is closed after tests

const getServerAddress = () => `http://127.0.0.1:${server.address().port}`;

describe('Chat Controller', () => {
  describe('POST /api/v1/complete', () => {
    it('should return a generated response', async () => {
      const mockResponse = { response: 'Hello, world!' };
      ChatService.generateResponse.mockResolvedValue(mockResponse);

      const response = await request(getServerAddress())
        .post('/api/v1/complete')
        .send({ prompt: 'Hello', model: 'test-model' })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
      expect(ChatService.generateResponse).toHaveBeenCalledWith({
        prompt: 'Hello',
        model: 'test-model',
      });
    });

    it('should handle errors gracefully', async () => {
      ChatService.generateResponse.mockRejectedValue(new Error('Service error'));

      const response = await request(getServerAddress())
        .post('/api/v1/complete')
        .send({ prompt: 'Hello', model: 'test-model' })
        .expect(500);

      expect(response.body).toMatchObject({
        error: true,
        message: 'Service error',
      });
    });
  });
});
