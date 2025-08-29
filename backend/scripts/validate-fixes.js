#!/usr/bin/env node
// backend/scripts/validate-fixes.js
import fs from 'fs';
import path from 'path';

console.log('🔍 Validating Security Fixes Implementation\n');

const checks = [
  {
    name: 'No duplicate User models',
    test: () => {
      const userJs = fs.existsSync('src/models/User.js');
      const userModelJs = fs.existsSync('src/models/user.model.js');
      return userJs && !userModelJs;
    }
  },
  {
    name: 'No duplicate Pet models', 
    test: () => {
      const petJs = fs.existsSync('src/models/Pet.js');
      const petModelJs = fs.existsSync('src/models/pet.model.js');
      return petJs && !petModelJs;
    }
  },
  {
    name: 'Session secret validation in index.js',
    test: () => {
      const content = fs.readFileSync('index.js', 'utf8');
      return content.includes('if (!SESSION_SECRET)');
    }
  },
  {
    name: '/me endpoint requires authentication',
    test: () => {
      const content = fs.readFileSync('src/routes/auth.routes.js', 'utf8');
      return content.includes("router.get('/me', requireAuth, me)");
    }
  },
  {
    name: 'bcrypt rounds configurable by environment',
    test: () => {
      const content = fs.readFileSync('src/utils/hash.js', 'utf8');
      return content.includes('NODE_ENV === \'production\' ? 12 : 10');
    }
  },
  {
    name: 'MongoDB User model index fixed',
    test: () => {
      const content = fs.readFileSync('src/models/User.js', 'utf8');
      return !content.includes('index: true') && content.includes('UserSchema.index({ email: 1 }');
    }
  },
  {
    name: 'Redis reconnection configured',
    test: () => {
      const content = fs.readFileSync('index.js', 'utf8');
      return content.includes('reconnectStrategy');
    }
  },
  {
    name: 'Session regeneration on login',
    test: () => {
      const content = fs.readFileSync('src/controllers/auth.controller.js', 'utf8');
      return content.includes('req.session.regenerate');
    }
  },
  {
    name: 'Ollama service timeout configured',
    test: () => {
      const content = fs.readFileSync('src/services/ollama.service.js', 'utf8');
      return content.includes('AbortController') && content.includes('OLLAMA_TIMEOUT');
    }
  },
  {
    name: 'CORS configuration externalized',
    test: () => {
      return fs.existsSync('src/config/cors.js');
    }
  },
  {
    name: 'JSON error handler implemented',
    test: () => {
      return fs.existsSync('src/middleware/jsonErrorHandler.js');
    }
  },
  {
    name: '.env.example comprehensive',
    test: () => {
      const content = fs.readFileSync('.env.example', 'utf8');
      return content.includes('SESSION_SECRET=') && 
             content.includes('OLLAMA_TIMEOUT=') &&
             content.includes('CORS_ORIGINS=');
    }
  },
  {
    name: 'Security enhancements configured',
    test: () => {
      return fs.existsSync('src/config/security.js');
    }
  },
  {
    name: 'Email index migration script exists',
    test: () => {
      return fs.existsSync('scripts/fix-email-index.js');
    }
  },
  {
    name: 'Setup script exists',
    test: () => {
      return fs.existsSync('scripts/setup.js');
    }
  }
];

let passed = 0;
let failed = 0;

checks.forEach(check => {
  try {
    if (check.test()) {
      console.log(`✅ ${check.name}`);
      passed++;
    } else {
      console.log(`❌ ${check.name}`);
      failed++;
    }
  } catch (error) {
    console.log(`❌ ${check.name} - Error: ${error.message}`);
    failed++;
  }
});

console.log(`\n📊 Results: ${passed} passed, ${failed} failed`);

if (failed === 0) {
  console.log('🎉 All security fixes implemented successfully!');
  console.log('\n📋 Next steps:');
  console.log('1. Copy .env.example to .env and configure');
  console.log('2. Run: npm run setup');
  console.log('3. Run: npm run fix-indexes (if needed)');
  console.log('4. Run: npm run dev');
} else {
  console.log('⚠️  Some fixes may need attention');
  process.exit(1);
}