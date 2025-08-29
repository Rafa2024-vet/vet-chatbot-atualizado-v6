#!/usr/bin/env node
// backend/scripts/setup.js
import 'dotenv/config';
import { createClient } from 'redis';
import mongoose from 'mongoose';
import { generateSecureSecret, validateEnvironment } from './utils.js';

console.log('🚀 VetChatBot Backend Setup\n');

async function main() {
  try {
    // 1. Validate environment
    console.log('1️⃣  Validating environment variables...');
    const validation = validateEnvironment();
    
    if (!validation.valid) {
      console.error('❌ Environment validation failed:');
      validation.errors.forEach(error => console.error(`   - ${error}`));
      process.exit(1);
    }
    console.log('   ✅ Environment variables OK\n');
    
    // 2. Test MongoDB connection
    console.log('2️⃣  Testing MongoDB connection...');
    try {
      await mongoose.connect(process.env.MONGO_URI);
      console.log(`   ✅ MongoDB connected: ${mongoose.connection.name}`);
      await mongoose.disconnect();
    } catch (err) {
      console.error(`   ❌ MongoDB connection failed: ${err.message}`);
      process.exit(1);
    }
    
    // 3. Test Redis connection
    console.log('\n3️⃣  Testing Redis connection...');
    try {
      const redis = createClient({ url: process.env.REDIS_URL });
      await redis.connect();
      await redis.ping();
      console.log('   ✅ Redis connected and responding');
      await redis.quit();
    } catch (err) {
      console.error(`   ❌ Redis connection failed: ${err.message}`);
      process.exit(1);
    }
    
    // 4. Generate secure secrets if needed
    console.log('\n4️⃣  Checking security configuration...');
    if (process.env.SESSION_SECRET?.includes('change-me') || 
        process.env.SESSION_SECRET?.includes('generate-a-strong')) {
      console.log('   ⚠️  Weak SESSION_SECRET detected');
      const newSecret = generateSecureSecret();
      console.log(`   💡 Suggested SESSION_SECRET: ${newSecret}`);
      console.log('   🔧 Update your .env file with this secure secret');
    } else {
      console.log('   ✅ SESSION_SECRET looks secure');
    }
    
    // 5. Check Ollama service (optional)
    console.log('\n5️⃣  Testing external services...');
    try {
      const response = await fetch(`${process.env.OLLAMA_URL}/api/version`, {
        signal: AbortSignal.timeout(5000)
      });
      
      if (response.ok) {
        const data = await response.json();
        console.log(`   ✅ Ollama service available: v${data.version}`);
      } else {
        console.log(`   ⚠️  Ollama service returned HTTP ${response.status}`);
      }
    } catch (err) {
      console.log(`   ⚠️  Ollama service unavailable: ${err.message}`);
      console.log('   💡 This is optional - the app will work without it');
    }
    
    console.log('\n🎉 Setup completed successfully!');
    console.log('\nNext steps:');
    console.log('   - Run: npm run dev (development)');
    console.log('   - Run: npm start (production)');
    console.log('   - Test: npm test');
    
  } catch (error) {
    console.error('\n💥 Setup failed:', error.message);
    process.exit(1);
  }
}

main();