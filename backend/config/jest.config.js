// backend/config/jest.config.js
/** @type {import('jest').Config} */
export default {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  transform: {
    '^.+\\.js$': 'babel-jest',
  },
  transformIgnorePatterns: ['/node_modules/'],
  setupFiles: ['<rootDir>/tests/jest.setup.js'],
  moduleFileExtensions: ['js', 'mjs', 'cjs', 'json'],
  collectCoverageFrom: ['src/**/*.js', '!src/**/__mocks__/**'],
  testTimeout: 30000, // Aumenta o timeout padrão para 30 segundos
};
