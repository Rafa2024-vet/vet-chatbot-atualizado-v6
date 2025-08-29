// backend/src/middleware/requestId.js
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import pino from 'pino';

const requestContext = new AsyncLocalStorage();
const logger = pino();

function requestIdMiddleware(req, res, next) {
  const incoming = typeof req.headers['x-request-id'] === 'string'
    ? req.headers['x-request-id'].trim()
    : '';

  const id = incoming || randomUUID();

  req.requestId = id;
  req.id = id;

  res.setHeader('x-request-id', id);

  logger.info({ requestId: id }, 'Request ID assigned');

  requestContext.run({ requestId: id }, () => next());
}

function getRequestId() {
  return requestContext.getStore()?.requestId || null;
}

// ✅ default + nomeados (compat com qualquer import)
export default requestIdMiddleware;
export { requestIdMiddleware, getRequestId, requestContext };
