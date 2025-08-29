#!/usr/bin/env node
// backend/scripts/comprehensive-test.js
import 'dotenv/config';
import { colors, colorize } from './utils.js';
import { createClient } from 'redis';
import mongoose from 'mongoose';
import { spawn } from 'child_process';
import fs from 'fs';

console.log(colorize('🧪 COMPREHENSIVE BACKEND TESTING SUITE\n', 'cyan'));

class TestSuite {
  constructor() {
    this.results = {
      total: 0,
      passed: 0,
      failed: 0,
      warnings: 0,
      tests: []
    };
    this.serverProcess = null;
    this.baseUrl = `http://localhost:${process.env.PORT || 5000}`;
  }

  log(message, status = 'info') {
    const icons = { pass: '✅', fail: '❌', warn: '⚠️', info: '📝' };
    const colorMap = { pass: 'green', fail: 'red', warn: 'yellow', info: 'blue' };
    
    console.log(`${icons[status] || ''} ${colorize(message, colorMap[status] || 'white')}`);
    
    this.results.tests.push({ message, status, timestamp: new Date().toISOString() });
    this.results.total++;
    if (status === 'pass') this.results.passed++;
    else if (status === 'fail') this.results.failed++;
    else if (status === 'warn') this.results.warnings++;
  }

  async test(name, testFn) {
    try {
      await testFn();
      this.log(name, 'pass');
    } catch (error) {
      this.log(`${name} - ${error.message}`, 'fail');
    }
  }

  async makeRequest(path, options = {}) {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, options);
      return {
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        data: response.headers.get('content-type')?.includes('application/json') 
          ? await response.json() 
          : await response.text()
      };
    } catch (error) {
      throw new Error(`Request failed: ${error.message}`);
    }
  }

  async startServer() {
    return new Promise((resolve, reject) => {
      console.log(colorize('\n🚀 Starting test server...', 'blue'));
      
      this.serverProcess = spawn('node', ['index.js'], {
        cwd: process.cwd(),
        env: { 
          ...process.env, 
          NODE_ENV: 'test',
          SESSION_SECRET: 'test-secret-32-chars-minimum-length',
          LOG_LEVEL: 'warn' // Reduce noise during tests
        },
        stdio: 'pipe'
      });

      let serverReady = false;

      this.serverProcess.stdout.on('data', (data) => {
        const output = data.toString();
        if (output.includes('HTTP server listening') || output.includes('listening on port')) {
          if (!serverReady) {
            serverReady = true;
            console.log(colorize('✅ Server started successfully', 'green'));
            resolve();
          }
        }
      });

      this.serverProcess.stderr.on('data', (data) => {
        console.error(colorize(`Server error: ${data}`, 'red'));
      });

      setTimeout(() => {
        if (!serverReady) {
          reject(new Error('Server failed to start within timeout'));
        }
      }, 10000);
    });
  }

  async stopServer() {
    if (this.serverProcess) {
      console.log(colorize('\n🛑 Stopping test server...', 'blue'));
      this.serverProcess.kill('SIGTERM');
      
      // Wait for graceful shutdown
      await new Promise((resolve) => {
        this.serverProcess.on('close', resolve);
        setTimeout(resolve, 2000); // Force close after 2s
      });
    }
  }

  // Test Categories

  async testEnvironmentValidation() {
    console.log(colorize('\n📋 ENVIRONMENT VALIDATION', 'cyan'));
    
    await this.test('SESSION_SECRET is configured', () => {
      if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
        throw new Error('SESSION_SECRET must be at least 32 characters');
      }
    });

    await this.test('Required environment variables present', () => {
      const required = ['MONGO_URI', 'REDIS_URL', 'CORS_ORIGINS'];
      for (const key of required) {
        if (!process.env[key]) {
          throw new Error(`Missing ${key}`);
        }
      }
    });

    await this.test('Database connections configured', () => {
      if (!process.env.MONGO_URI.includes('vetchat')) {
        throw new Error('MONGO_URI should specify vetchat database');
      }
    });
  }

  async testDatabaseConnections() {
    console.log(colorize('\n🗄️ DATABASE CONNECTIONS', 'cyan'));

    await this.test('MongoDB connection', async () => {
      try {
        await mongoose.connect(process.env.MONGO_URI);
        await mongoose.connection.db.admin().ping();
        await mongoose.disconnect();
      } catch (error) {
        throw new Error(`MongoDB connection failed: ${error.message}`);
      }
    });

    await this.test('Redis connection', async () => {
      try {
        const redis = createClient({ url: process.env.REDIS_URL });
        await redis.connect();
        await redis.ping();
        await redis.quit();
      } catch (error) {
        throw new Error(`Redis connection failed: ${error.message}`);
      }
    });
  }

  async testHealthEndpoints() {
    console.log(colorize('\n🏥 HEALTH ENDPOINTS', 'cyan'));

    await this.test('Health check endpoint', async () => {
      const response = await this.makeRequest('/api/healthz');
      if (response.status !== 200) {
        throw new Error(`Health check failed with status ${response.status}`);
      }
      if (!response.data.status || response.data.status !== 'ok') {
        throw new Error('Health check returned invalid status');
      }
    });

    await this.test('Readiness check endpoint', async () => {
      const response = await this.makeRequest('/api/readyz');
      if (response.status !== 200) {
        throw new Error(`Readiness check failed with status ${response.status}`);
      }
    });

    await this.test('Metrics endpoint', async () => {
      const response = await this.makeRequest('/api/metrics');
      if (response.status !== 200) {
        throw new Error(`Metrics endpoint failed with status ${response.status}`);
      }
      if (!response.data.includes('app_ready')) {
        throw new Error('Metrics missing expected metrics');
      }
    });
  }

  async testSecurityHeaders() {
    console.log(colorize('\n🛡️ SECURITY HEADERS', 'cyan'));

    await this.test('Security headers present', async () => {
      const response = await this.makeRequest('/api/healthz');
      
      const requiredHeaders = [
        'x-content-type-options',
        'x-frame-options',
        'x-xss-protection',
        'content-security-policy'
      ];

      for (const header of requiredHeaders) {
        if (!response.headers[header]) {
          throw new Error(`Missing security header: ${header}`);
        }
      }
    });

    await this.test('X-Powered-By header hidden', async () => {
      const response = await this.makeRequest('/api/healthz');
      if (response.headers['x-powered-by']) {
        throw new Error('X-Powered-By header should be hidden');
      }
    });

    await this.test('CORS headers configured', async () => {
      const response = await this.makeRequest('/api/healthz', {
        headers: { 'Origin': 'http://localhost:3000' }
      });
      
      if (!response.headers['access-control-allow-origin']) {
        throw new Error('CORS headers not configured');
      }
    });
  }

  async testAuthenticationFlow() {
    console.log(colorize('\n🔐 AUTHENTICATION FLOW', 'cyan'));

    await this.test('/me endpoint requires authentication', async () => {
      const response = await this.makeRequest('/api/auth/me');
      if (response.status !== 401) {
        throw new Error(`Expected 401, got ${response.status}`);
      }
    });

    let sessionCookie = null;

    await this.test('User registration works', async () => {
      const testUser = {
        name: 'Test User',
        email: `test-${Date.now()}@example.com`,
        password: 'TestPassword123!'
      };

      const response = await this.makeRequest('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testUser)
      });

      if (response.status !== 201) {
        throw new Error(`Registration failed with status ${response.status}: ${JSON.stringify(response.data)}`);
      }

      // Extract session cookie
      const setCookie = response.headers['set-cookie'];
      if (setCookie) {
        sessionCookie = setCookie.split(';')[0];
      }

      if (!response.data.user || !response.data.user.email) {
        throw new Error('Registration response missing user data');
      }
    });

    await this.test('Authenticated /me endpoint works', async () => {
      if (!sessionCookie) {
        throw new Error('No session cookie from registration');
      }

      const response = await this.makeRequest('/api/auth/me', {
        headers: { 'Cookie': sessionCookie }
      });

      if (response.status !== 200) {
        throw new Error(`Authenticated /me failed with status ${response.status}`);
      }

      if (!response.data.user) {
        throw new Error('/me endpoint should return user data when authenticated');
      }
    });

    await this.test('Logout works', async () => {
      if (!sessionCookie) {
        throw new Error('No session cookie for logout test');
      }

      const response = await this.makeRequest('/api/auth/logout', {
        method: 'POST',
        headers: { 'Cookie': sessionCookie }
      });

      if (response.status !== 200) {
        throw new Error(`Logout failed with status ${response.status}`);
      }
    });
  }

  async testValidationMiddleware() {
    console.log(colorize('\n✅ VALIDATION MIDDLEWARE', 'cyan'));

    await this.test('Invalid JSON handled gracefully', async () => {
      const response = await this.makeRequest('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{ invalid: json, missing: quotes }'
      });

      if (response.status !== 400) {
        throw new Error(`Expected 400 for invalid JSON, got ${response.status}`);
      }

      if (!response.data.error || response.data.error !== 'INVALID_JSON') {
        throw new Error('Invalid JSON should return specific error code');
      }
    });

    await this.test('Input validation works', async () => {
      const response = await this.makeRequest('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '', // Invalid: too short
          email: 'not-an-email', // Invalid format
          password: '123' // Too short
        })
      });

      if (response.status !== 400) {
        throw new Error(`Expected 400 for validation errors, got ${response.status}`);
      }

      if (!response.data.error || response.data.error !== 'VALIDATION_ERROR') {
        throw new Error('Validation should return VALIDATION_ERROR');
      }
    });
  }

  async testRateLimiting() {
    console.log(colorize('\n🚦 RATE LIMITING', 'cyan'));

    await this.test('Rate limiting headers present', async () => {
      const response = await this.makeRequest('/api/healthz');
      
      if (!response.headers['x-ratelimit-limit']) {
        this.log('Rate limit headers not found - may be disabled in test', 'warn');
        return;
      }

      if (!response.headers['x-ratelimit-remaining']) {
        throw new Error('Missing X-RateLimit-Remaining header');
      }
    });
  }

  async testErrorHandling() {
    console.log(colorize('\n🚨 ERROR HANDLING', 'cyan'));

    await this.test('404 for non-existent routes', async () => {
      const response = await this.makeRequest('/api/nonexistent');
      if (response.status !== 404) {
        throw new Error(`Expected 404, got ${response.status}`);
      }
    });

    await this.test('Error responses have consistent format', async () => {
      const response = await this.makeRequest('/api/auth/me');
      if (response.status !== 401) {
        throw new Error('Expected 401 for unauthenticated request');
      }

      if (!response.data.error) {
        throw new Error('Error responses should have error field');
      }
    });
  }

  async testCORSConfiguration() {
    console.log(colorize('\n🌐 CORS CONFIGURATION', 'cyan'));

    await this.test('CORS allows configured origins', async () => {
      const allowedOrigin = 'http://localhost:3000';
      const response = await this.makeRequest('/api/healthz', {
        headers: { 'Origin': allowedOrigin }
      });

      const corsHeader = response.headers['access-control-allow-origin'];
      if (corsHeader !== allowedOrigin) {
        throw new Error(`Expected CORS origin ${allowedOrigin}, got ${corsHeader}`);
      }
    });

    await this.test('CORS credentials enabled', async () => {
      const response = await this.makeRequest('/api/healthz', {
        headers: { 'Origin': 'http://localhost:3000' }
      });

      const corsCredentials = response.headers['access-control-allow-credentials'];
      if (corsCredentials !== 'true') {
        throw new Error('CORS credentials should be enabled');
      }
    });
  }

  async testFileStructure() {
    console.log(colorize('\n📁 FILE STRUCTURE', 'cyan'));

    const criticalFiles = [
      'src/config/cors.js',
      'src/config/security.js',
      'src/middleware/jsonErrorHandler.js',
      'src/models/User.js',
      'src/models/Pet.js',
      'scripts/fix-email-index.js',
      'scripts/setup.js',
      '.env.example'
    ];

    for (const file of criticalFiles) {
      await this.test(`${file} exists`, () => {
        if (!fs.existsSync(file)) {
          throw new Error(`Missing critical file: ${file}`);
        }
      });
    }

    const removedFiles = [
      'src/models/user.model.js',
      'src/models/pet.model.js',
      'src/middleware/validate.js'
    ];

    for (const file of removedFiles) {
      await this.test(`${file} removed (no duplicates)`, () => {
        if (fs.existsSync(file)) {
          throw new Error(`Duplicate file should be removed: ${file}`);
        }
      });
    }
  }

  async runAllTests() {
    try {
      // Pre-flight tests (no server needed)
      await this.testEnvironmentValidation();
      await this.testDatabaseConnections();
      await this.testFileStructure();

      // Server-dependent tests
      await this.startServer();
      
      // Give server time to fully initialize
      await new Promise(resolve => setTimeout(resolve, 2000));

      await this.testHealthEndpoints();
      await this.testSecurityHeaders();
      await this.testAuthenticationFlow();
      await this.testValidationMiddleware();
      await this.testRateLimiting();
      await this.testErrorHandling();
      await this.testCORSConfiguration();

    } catch (error) {
      this.log(`Test suite error: ${error.message}`, 'fail');
    } finally {
      await this.stopServer();
    }
  }

  printSummary() {
    console.log(colorize('\n📊 TEST SUMMARY', 'cyan'));
    console.log('='.repeat(50));
    
    console.log(colorize(`Total Tests: ${this.results.total}`, 'blue'));
    console.log(colorize(`Passed: ${this.results.passed}`, 'green'));
    console.log(colorize(`Failed: ${this.results.failed}`, this.results.failed > 0 ? 'red' : 'green'));
    console.log(colorize(`Warnings: ${this.results.warnings}`, this.results.warnings > 0 ? 'yellow' : 'blue'));

    const successRate = this.results.total > 0 ? (this.results.passed / this.results.total * 100).toFixed(1) : 0;
    console.log(colorize(`Success Rate: ${successRate}%`, successRate > 90 ? 'green' : successRate > 70 ? 'yellow' : 'red'));

    if (this.results.failed === 0 && this.results.warnings === 0) {
      console.log(colorize('\n🎉 ALL TESTS PASSED! Backend is production-ready!', 'green'));
    } else if (this.results.failed === 0) {
      console.log(colorize('\n✅ All tests passed with some warnings to review', 'yellow'));
    } else {
      console.log(colorize('\n❌ Some tests failed. Please review and fix issues.', 'red'));
    }

    return this.results.failed === 0;
  }

  async saveResults() {
    const report = {
      timestamp: new Date().toISOString(),
      summary: {
        total: this.results.total,
        passed: this.results.passed,
        failed: this.results.failed,
        warnings: this.results.warnings,
        successRate: this.results.total > 0 ? (this.results.passed / this.results.total * 100) : 0
      },
      tests: this.results.tests,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch
      }
    };

    fs.writeFileSync('test-results.json', JSON.stringify(report, null, 2));
    console.log(colorize('\n💾 Test results saved to test-results.json', 'blue'));
  }
}

// Run tests if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  const testSuite = new TestSuite();
  
  try {
    await testSuite.runAllTests();
    const success = testSuite.printSummary();
    await testSuite.saveResults();
    
    process.exit(success ? 0 : 1);
  } catch (error) {
    console.error(colorize(`\n💥 Test suite crashed: ${error.message}`, 'red'));
    process.exit(1);
  }
}

export default TestSuite;