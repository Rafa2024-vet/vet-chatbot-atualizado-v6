/**
 * backend/src/middlewares/validate.js
 * Middleware genérico de validação.
 *
 * Suporta:
 *  - Zod (schema.safeParse / schema.parse)
 *  - Joi (schema.validate)
 *  - Função custom (schema(data) -> dataValidado)
 *
 * Uso nas rotas:
 *   import validate from '../middlewares/validate.js';
 *   router.post('/rota', validate({ body: z.object({...}) }), handler);
 */

function isZodSchema(schema) {
  return typeof schema?.safeParse === 'function' || typeof schema?.parse === 'function';
}

function isJoiSchema(schema) {
  return typeof schema?.validate === 'function';
}

export function runSchema(schema, data, where) {
  if (!schema) return data;

  // Zod
  if (isZodSchema(schema)) {
    if (typeof schema.safeParse === 'function') {
      const result = schema.safeParse(data);
      if (!result.success) {
        const details =
          result.error?.issues?.map((i) => ({
            path: Array.isArray(i.path) ? i.path.join('.') : String(i.path ?? ''),
            message: i.message,
            code: i.code,
          })) ?? [{ message: result.error?.message || 'Validation error' }];

        const err = new Error('VALIDATION_ERROR');
        err.status = 400;
        err.details = { where, issues: details };
        throw err;
      }
      return result.data;
    }

    // schema.parse sem safeParse
    try {
      return schema.parse(data);
    } catch (e) {
      const details =
        e?.issues?.map((i) => ({
          path: Array.isArray(i.path) ? i.path.join('.') : String(i.path ?? ''),
          message: i.message,
          code: i.code,
        })) ?? [{ message: e?.message || 'Validation error' }];

      const err = new Error('VALIDATION_ERROR');
      err.status = 400;
      err.details = { where, issues: details };
      throw err;
    }
  }

  // Joi
  if (isJoiSchema(schema)) {
    const { error, value } = schema.validate(data, {
      abortEarly: false,
      stripUnknown: true,
    });
    if (error) {
      const details =
        error.details?.map((d) => ({
          path: Array.isArray(d.path) ? d.path.join('.') : String(d.path ?? ''),
          message: d.message,
          type: d.type,
        })) ?? [{ message: error.message }];

      const err = new Error('VALIDATION_ERROR');
      err.status = 400;
      err.details = { where, issues: details };
      throw err;
    }
    return value;
  }

  // Função custom
  if (typeof schema === 'function') {
    const out = schema(data);
    return out ?? data;
  }

  // Sem schema reconhecido → não altera o dado
  return data;
}

export default function validate(schemas = {}) {
  return (req, res, next) => {
    try {
      if (schemas.body) req.body = runSchema(schemas.body, req.body, 'body');
      if (schemas.params) req.params = runSchema(schemas.params, req.params, 'params');
      if (schemas.query) req.query = runSchema(schemas.query, req.query, 'query');
      return next();
    } catch (err) {
      const status = err.status || 400;
      return res.status(status).json({
        error: 'VALIDATION_ERROR',
        code: 'INVALID_INPUT',
        message: 'Dados de entrada inválidos',
        details: err.details?.issues || [{ message: err.message }],
        where: err.details?.where,
      });
    }
  };
}
