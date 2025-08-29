// backend/config/jest.config.js
/** @type {import('jest').Config} */
export default {
  // Ambiente de execução
  testEnvironment: 'node',

  // Onde encontrar os testes
  testMatch: ['**/tests/**/*.test.js'],

  // Transpila ESM (import/export) para Jest usar sem erro
  transform: {
    '^.+\\.[jt]sx?$': ['babel-jest', { rootMode: 'upward' }]
  },

  // Ignora node_modules
  transformIgnorePatterns: ['/node_modules/'],

  // Arquivos executados antes dos testes (útil p/ setar env, mocks)
  setupFiles: ['<rootDir>/tests/jest.setup.js'],

  // Extensões suportadas
  moduleFileExtensions: ['js', 'mjs', 'cjs', 'json'],

  // (Opcional) Cobertura
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/**/__mocks__/**'
  ]
};
