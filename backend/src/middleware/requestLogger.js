// src/middleware/requestLogger.js

import pino from 'pino';

/**
 * Logger utilitário leve para testes/instrumentação.
 * Exporta:
 *  - default + nomeado: requestLogger (middleware)
 *  - nomeados: httpLogger (alias), logInfo, logWarn, logError
 */

const logger = pino();

function ts() {
  return new Date().toISOString();
}

function safeMeta(meta = {}) {
  try {
    const plain = {};
    for (const [k, v] of Object.entries(meta)) {
      if (k === 'req' || k === 'res' || k === 'response') continue;
      plain[k] = v instanceof Error ? v.message : v;
    }
    const str = JSON.stringify(plain);
    return str === '{}' ? '' : ` ${str}`;
  } catch {
    return '';
  }
}

export function logInfo(message, meta = {}) {
  logger.info(meta, message);
}

export function logWarn(message, meta = {}) {
  logger.warn(meta, message);
}

export function logError(err, meta = {}) {
  const errorMeta = {
    ...meta,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  };
  logger.error(errorMeta, 'Error occurred');
}

/**
 * Middleware HTTP por request.
 */
export function requestLogger(req, res, next) {
  const start = Date.now();
  const id = req.id || req.requestId || '-';
  const url = req.originalUrl || req.url;

  logInfo(`-> ${req.method} ${url}`, { requestId: id });

  res.on('finish', () => {
    const ms = Date.now() - start;
    const level =
      res.statusCode >= 500 ? logError : res.statusCode >= 400 ? logWarn : logInfo;
    level(`<- ${req.method} ${url} ${res.statusCode} (${ms}ms)`, {
      requestId: id,
    });
  });

  next();
}

// Compatível com import default, nomeado e alias httpLogger
export default requestLogger;
export const httpLogger = requestLogger;
