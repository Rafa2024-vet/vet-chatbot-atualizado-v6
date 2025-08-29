// backend/src/config/security.js
/**
 * Enhanced security configuration for production
 */

export const helmetConfig = {
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': [
        "'self'",
        // Only allow inline scripts in development
        ...(process.env.NODE_ENV === 'development' ? ["'unsafe-inline'"] : [])
      ],
      'style-src': ["'self'", "'unsafe-inline'"], // CSS often needs inline styles
      'img-src': ["'self'", 'data:', 'https:'],
      'connect-src': [
        "'self'",
        ...(process.env.OLLAMA_URL ? [process.env.OLLAMA_URL] : []),
        // Allow connections to metrics endpoints in development
        ...(process.env.NODE_ENV === 'development' ? ['http://localhost:*'] : [])
      ],
      'font-src': ["'self'"],
      'object-src': ["'none'"],
      'media-src': ["'self'"],
      'frame-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
    },
  },
  
  // Enforce HTTPS in production
  hsts: process.env.NODE_ENV === 'production' ? {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  } : false,
  
  // Prevent clickjacking
  frameguard: { action: 'deny' },
  
  // Prevent MIME type sniffing
  noSniff: true,
  
  // Enable XSS protection
  xssFilter: true,
  
  // Control referrer information
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  
  // Cross-origin policies
  crossOriginEmbedderPolicy: process.env.NODE_ENV === 'production',
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-site' },
  
  // Hide X-Powered-By header (already done in index.js but adding for completeness)
  hidePoweredBy: true,
};

// Security headers for API responses
export const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Strict-Transport-Security': process.env.NODE_ENV === 'production' 
    ? 'max-age=31536000; includeSubDomains; preload'
    : undefined,
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// Sanitize user input to prevent XSS
export function sanitizeInput(input) {
  if (typeof input !== 'string') return input;
  
  return input
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/javascript:/gi, '') // Remove javascript: URLs
    .replace(/on\w+=/gi, '') // Remove event handlers
    .trim();
}

// Validate and sanitize object recursively
export function sanitizeObject(obj) {
  if (obj === null || typeof obj !== 'object') {
    return typeof obj === 'string' ? sanitizeInput(obj) : obj;
  }
  
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  
  const sanitized = {};
  for (const [key, value] of Object.entries(obj)) {
    // Skip prototype pollution attempts
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    
    sanitized[key] = sanitizeObject(value);
  }
  
  return sanitized;
}

// Middleware to add security headers
export function addSecurityHeaders(req, res, next) {
  Object.entries(securityHeaders).forEach(([header, value]) => {
    if (value !== undefined) {
      res.setHeader(header, value);
    }
  });
  next();
}

// Input sanitization middleware
export function sanitizeInputMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }
  
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }
  
  next();
}

export default {
  helmetConfig,
  securityHeaders,
  sanitizeInput,
  sanitizeObject,
  addSecurityHeaders,
  sanitizeInputMiddleware,
};