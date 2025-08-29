// src/middleware/validateBody.js
import { validationError } from './errorHandler.js';
import pino from 'pino';

const logger = pino();

/**
 * validateBody(schema) — usa schema.validate(req.body)
 * e, se inválido, passa um erro padronizado ao errorHandler.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      allowUnknown: false,
    });

    if (error) {
      const details = error.details?.map(d => ({
        path: Array.isArray(d.path) ? d.path.join('.') : d.path,
        message: d.message,
        type: d.type,
      })) || [];

      logger.warn({
        requestId: req.id || req.requestId || '-',
        details,
      }, 'Validation failed for request body');

      return next(
        validationError('Payload inválido', { details }, 400)
      );
    }

    req.body = value;
    next();
  };
}

export default validateBody;
