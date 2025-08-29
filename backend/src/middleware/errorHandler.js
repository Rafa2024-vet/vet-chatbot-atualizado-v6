// src/middleware/errorHandler.js
import pino from 'pino';

const logger = pino();

/**
 * Cria um erro de validação com status 422 por padrão.
 * Mantém compatibilidade com os testes que esperam:
 * { success:false, error:{ code:'VALIDATION_ERROR', message, details } }
 */
export function validationError(message = 'Validation failed', details = {}, status = 422) {
  const err = new Error(message);
  err.name = 'ValidationError';
  err.code = 'VALIDATION_ERROR';
  err.statusCode = status || 422;
  err.details = details;
  // sinaliza que podemos expor a mensagem ao cliente
  err.expose = true;
  return err;
}

/**
 * Middleware 404 para rotas inexistentes.
 * Encaminha para o errorHandler e já define x-request-id.
 */
export function notFoundHandler(req, res, next) {
  const err = new Error(`Route ${req.method} ${req.originalUrl} not found`);
  err.code = 'ROUTE_NOT_FOUND';
  err.statusCode = 404;
  err.expose = true;
  // propaga um request-id mesmo sem o middleware de requestId
  const rid =
    req?.id ||
    req?.requestId ||
    req?.headers?.['x-request-id'] ||
    '-';
  if (!res.getHeader('x-request-id')) {
    res.setHeader('x-request-id', rid);
  }
  return next(err);
}

/**
 * Handler global de erros.
 * - Normaliza códigos/HTTP status
 * - Loga de forma consistente
 * - Responde no formato que os testes validam
 */
export function errorHandler(err, req, res, next) {
  try {
  // --- Inferência de status / código
  let status =
    err?.statusCode ??
    err?.status ??
    (err?.type === 'entity.parse.failed' ? 422 : undefined);

  let code =
    err?.code ??
    (status === 404
      ? 'ROUTE_NOT_FOUND'
      : status === 422
      ? 'VALIDATION_ERROR'
      : status === 400
      ? 'BAD_REQUEST'
      : 'INTERNAL_ERROR');

  // Se for erro de JSON inválido do body-parser
  if (err?.type === 'entity.parse.failed') {
    status = 422;
    code = 'INVALID_JSON';
    // preserve a mensagem original, mas marque como exposta
    err.expose = true;
  }

  // Erros de validação (Joi/Zod/etc) -> 422
  const isValidation =
    err?.code === 'VALIDATION_ERROR' ||
    err?.name === 'ValidationError' ||
    err?.isJoi ||
    err?.isZodError;

  if (isValidation) {
    // Se a origem já definiu um status (ex.: 400 via Joi/validateBody), preserva.
    if (!status) status = 422;
    if (!code) code = 'VALIDATION_ERROR';
  }

  // Fallbacks finais
  if (!status) status = 500;
  if (!code) code = status >= 500 ? 'INTERNAL_ERROR' : 'BAD_REQUEST';

  const requestId =
    req?.id || req?.requestId || req?.headers?.['x-request-id'] || '-';

  // --- Monta payload no formato esperado pelos testes
  const payload = {
    success: false,
    error: {
      code,
      message:
        (err && typeof err.message === 'string' && err.message) ||
        (code === 'INVALID_JSON' ? 'Invalid JSON payload' : 'Unexpected error'),
      // details aparece somente quando houver algo útil
      ...(err?.details ? { details: err.details } : {}),
    },
    // opcional (útil para depuração)
    requestId,
  };

  // --- Logging
  const metaForLog = {
    requestId,
    statusCode: status,
    code: payload.error.code,
    error: payload.error.message,
  };

  if (status >= 500) {
    logger.error({ err, ...metaForLog }, 'Internal server error');
  } else {
    // Mantém a linha "WARN: Error in <METHOD> <URL>" vista nos seus logs
    logger.warn(metaForLog, `Error in ${req?.method} ${req?.originalUrl}`);
  }

  // --- Resposta
  // Evita duplo envio se cabeçalhos já foram enviados
  if (res.headersSent) {
    return next(err);
  }
  // Garante x-request-id no erro
  const rid =
    req?.id ||
    req?.requestId ||
    req?.headers?.['x-request-id'] ||
    '-';
  if (!res.getHeader('x-request-id')) {
    res.setHeader('x-request-id', rid);
  }
  return res.status(status).json(payload);
  } catch (e) {
    // Se algo der errado aqui, deixa o default handler do Express assumir
    return next(e);
  }
}

export default errorHandler;
