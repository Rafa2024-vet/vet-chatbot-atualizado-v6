// backend/src/middleware/jsonErrorHandler.js
import pino from 'pino';

const logger = pino();

/**
 * Middleware para tratar erros de JSON malformado
 * Deve ser usado APÓS express.json() e antes das rotas
 */
export function jsonErrorHandler() {
  return (err, req, res, next) => {
    // Check if it's a JSON parsing error
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      logger.warn({
        error: err.message,
        position: err.body || 'unknown',
        received: req.headers['content-type']
      }, 'Invalid JSON payload detected');

      return res.status(400).json({
        error: 'INVALID_JSON',
        code: 'JSON_PARSE_ERROR',
        message: 'Payload JSON inválido. Verifique a sintaxe.',
        details: {
          position: err.body || 'unknown',
          received: req.headers['content-type'],
          expectedFormat: 'application/json'
        },
        help: {
          valid: { name: "John", email: "john@example.com" },
          invalid: "{ name: John, email: john@example.com }",
          tips: [
            "Use aspas duplas para chaves e strings",
            "Não esqueça vírgulas entre propriedades", 
            "Feche todas as chaves e colchetes",
            "Use true/false em minúsculas para booleanos"
          ]
        }
      });
    }

    // If it's not a JSON error, pass to the next error handler
    next(err);
  };
}

export default jsonErrorHandler;