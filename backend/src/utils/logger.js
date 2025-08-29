// backend/src/utils/logger.js
import winston from 'winston';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logDir = path.join(__dirname, '../../logs');

// Garantir que o diretório de logs existe
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Configuração do logger
export const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
  ),
  defaultMeta: { service: 'vetchatbot' },
  transports: [
    // Arquivo de erros
    new winston.transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5
    }),
    
    // Arquivo para todos os logs
    new winston.transports.File({
      filename: path.join(logDir, 'combined.log'),
      maxsize: 5242880, // 5MB
      maxFiles: 5
    }),
    
    // Console (apenas em desenvolvimento)
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize({ all: true }),
        winston.format.printf((info) => {
          const { timestamp, level, message } = info;
          return `${timestamp} [${level}]: ${message}`;
        })
      )
    })
  ]
});

// Função para logs de erro estruturados
export const logError = (error, context = {}) => {
  logger.error(`Error in ${context.function || 'unknown'}: ${error.message}`, {
    error: error.message,
    stack: error.stack,
    context
  });
};

// Função para logs de requisições de IA
export const logAIRequest = (model, prompt, response, duration) => {
  // Limitar o tamanho do prompt e da resposta para evitar logs muito grandes
  const promptPreview = prompt.length > 100 ? prompt.substring(0, 100) + '...' : prompt;
  const responsePreview = response?.length > 100 ? response.substring(0, 100) + '...' : response;
  
  logger.info(`AI Request: ${model} - Duration: ${duration}ms`, {
    model,
    promptPreview,
    responsePreview,
    duration
  });
  
  // Log detalhado em desenvolvimento
  if (process.env.NODE_ENV !== 'production' && process.env.LOG_LEVEL === 'debug') {
    logger.debug(`Full AI Interaction:
    Model: ${model}
    Duration: ${duration}ms
    -------- Prompt --------
    ${prompt}
    -------- Response --------
    ${response}
    `);
  }
};

// Função para logs de requisições HTTP
export const logRequest = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`HTTP ${req.method} ${req.originalUrl} - ${res.statusCode} - ${duration}ms`);
  });
  
  next();
};

// Redact sensitive information from logs
const redactSensitiveInfo = (message) => {
  const sensitiveKeys = ['SESSION_SECRET', 'REDIS_URL', 'MONGO_URI'];
  let redactedMessage = message;
  sensitiveKeys.forEach((key) => {
    const value = process.env[key];
    if (value) {
      redactedMessage = redactedMessage.replace(new RegExp(value, 'g'), '[REDACTED]');
    }
  });
  return redactedMessage;
};

// Wrap the logger to redact sensitive information
const originalLog = logger.log;
logger.log = (level, message, ...args) => {
  const safeMessage = redactSensitiveInfo(message);
  originalLog.call(logger, level, safeMessage, ...args);
};

export default logger;