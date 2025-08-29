// backend/tests/jest.setup.js

// Ambiente de testes
process.env.NODE_ENV = process.env.NODE_ENV || 'test';

// Flags/mocks úteis ao seu projeto (ajuste conforme necessário)
process.env.MOCK_ORCHESTRATOR = process.env.MOCK_ORCHESTRATOR || '1';

// (Opcional) Silenciar logs durante os testes
// Descomente se quiser menos ruído no console do Jest
// process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'error';
// process.env.PINO_LOG_LEVEL = process.env.PINO_LOG_LEVEL || 'error';

// (Opcional) Se você usa fetch em Node:
// global.fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));

// (Opcional) Timeout global dos testes (ms)
// jest.setTimeout(15000);

// (Opcional) Mock genérico de Date/Time, timers, etc.
// jest.useFakeTimers();
