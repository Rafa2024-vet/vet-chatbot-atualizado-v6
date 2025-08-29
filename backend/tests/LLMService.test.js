import { describe, it, expect, jest } from '@jest/globals';
import http from 'http';
import axios from 'axios';

jest.mock('axios', () => {
  return {
    get: jest.fn(),
    post: jest.fn(),
  };
});

jest.setTimeout(60000); // Increase timeout to 60 seconds for long-running tests

describe('LLMService', () => {
  const llmService = new LLMService();

  let server;
  beforeAll(() => {
    server = http.createServer((req, res) => res.end('Test server running'));
    server.listen();
  });

  afterAll(async () => {
    console.log('Closing server for LLMService tests');
    if (server && server.close) {
      await server.close();
    }
  }); // Ensure server is closed after tests

  const getServerAddress = () => `http://127.0.0.1:${server.address().port}`;

  describe('generate', () => {
    it('should return a response from Ollama', async () => {
      const mockResponse = { data: { response: 'Hello, world!' } };
      axios.post.mockResolvedValue(mockResponse);

      const result = await llmService.generate('Hello');

      expect(result).toBe('Hello, world!');
      expect(axios.post).toHaveBeenCalledWith(
        `${llmService.ollamaUrl}/api/generate`,
        expect.any(Object),
        expect.any(Object)
      );
    });

    it('should fallback to OpenAI if Ollama fails', async () => {
      const mockOllamaError = new Error('Ollama unavailable');
      const mockOpenAIResponse = { data: { choices: [{ text: 'Fallback response' }] } };

      axios.post
        .mockRejectedValueOnce(mockOllamaError) // Ollama fails
        .mockResolvedValueOnce(mockOpenAIResponse); // OpenAI succeeds

      const result = await llmService.generate('Hello');

      expect(result).toBe('Fallback response');
      expect(axios.post).toHaveBeenCalledTimes(2);
    });

    it('should return a fallback response if all providers fail', async () => {
      axios.post.mockRejectedValue(new Error('All providers failed'));

      const result = await llmService.generate('Hello');

      expect(result).toContain('Entendi. Pode me dar mais detalhes');
    });
  });

  describe('checkAvailability', () => {
    it('should set isAvailable to true if Ollama is reachable', async () => {
      axios.get.mockResolvedValue({ data: { models: [{ name: 'llama3.2' }] } });

      await llmService.checkAvailability();

      expect(llmService.isAvailable).toBe(true);
      expect(llmService.model).toBe('llama3.2');
    });

    it('should set isAvailable to false if Ollama is unreachable', async () => {
      axios.get.mockRejectedValue(new Error('Network error'));

      await llmService.checkAvailability();

      expect(llmService.isAvailable).toBe(false);
    });
  });
});
