// backend/scripts/utils.js
import crypto from 'crypto';

/**
 * Generate a cryptographically secure random secret
 */
export function generateSecureSecret(length = 64) {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Validate required environment variables
 */
export function validateEnvironment() {
  const required = [
    'NODE_ENV',
    'PORT', 
    'MONGO_URI',
    'REDIS_URL',
    'SESSION_SECRET',
    'CORS_ORIGINS'
  ];
  
  const errors = [];
  
  for (const key of required) {
    if (!process.env[key]) {
      errors.push(`Missing required environment variable: ${key}`);
    }
  }
  
  // Validate specific values
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length < 32) {
    errors.push('SESSION_SECRET must be at least 32 characters long');
  }
  
  if (process.env.NODE_ENV && !['development', 'production', 'test'].includes(process.env.NODE_ENV)) {
    errors.push('NODE_ENV must be one of: development, production, test');
  }
  
  if (process.env.PORT && isNaN(parseInt(process.env.PORT))) {
    errors.push('PORT must be a valid number');
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Check if a service is healthy
 */
export async function checkServiceHealth(url, timeout = 5000) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeout)
    });
    
    return {
      healthy: response.ok,
      status: response.status,
      url
    };
  } catch (error) {
    return {
      healthy: false,
      error: error.message,
      url
    };
  }
}

/**
 * Format bytes to human readable format
 */
export function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

/**
 * Color console output
 */
export const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m'
};

export function colorize(text, color) {
  return `${colors[color] || ''}${text}${colors.reset}`;
}