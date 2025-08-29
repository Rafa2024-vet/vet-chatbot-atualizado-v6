// tests/setup.js (ESM + Jest 30)
import { jest } from '@jest/globals';
import dotenv from 'dotenv-safe';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Carrega .env validando contra .env.example
dotenv.config({
  allowEmptyValues: false,
  example: path.join(__dirname, '../.env.example'),
  path: path.join(__dirname, '../.env')
});

// Silencia logs nos testes (facilita leitura)
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};
