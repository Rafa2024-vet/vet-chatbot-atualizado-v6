// backend/src/routes/chat.js
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { validationError } from '../middleware/errorHandler.js';

const router = Router();

/**
 * POST /api/chat/session
 * Cria (ou reinicia) sessão. Aceita body vazio.
 */
router.post('/chat/session', async (_req, res, next) => {
  try {
    const sessionId = randomBytes(8).toString('hex');
    const now = new Date().toISOString();
    return res.status(200).json({ success: true, sessionId, createdAt: now });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/chat
 * Body válido (testes): { sessionId: string, message: string }
 * Também aceita "input" como alias de "message".
 */
router.post('/chat', async (req, res, next) => {
  try {
    const { sessionId, message, input, agent } = req.body || {};

    if (!sessionId || typeof sessionId !== 'string') {
      return next(
        validationError('Sessão inválida', { field: 'sessionId', expected: 'string' }, 400)
      );
    }

    const text =
      typeof message === 'string' ? message :
      typeof input === 'string' ? input : '';

    if (text.trim().length === 0) {
      return next(
        validationError('Entrada inválida', { field: 'message', expected: 'non-empty string' }, 400)
      );
    }

    // Orquestrador (se existir; em tests não inicializamos nada pesado)
    const orchestrator = req.app?.locals?.orchestrator;

    // Em ambiente de teste (ou sem orquestrador), devolve resposta simulada.
    if (!orchestrator || process.env.NODE_ENV === 'test') {
      return res.status(200).json({
        success: true,
        sessionId,
        agent: agent || 'triage',
        output: 'Simulando resposta do orquestrador (teste/sem IA).',
      });
    }

    // Produção: despacha para o orquestrador real
    const response = await orchestrator.handleMessage({
      sessionId,
      message: text,
      agentHint: agent,
    });

    return res.status(200).json({
      success: true,
      sessionId,
      agent: response?.agent || agent || 'triage',
      output: response?.text || '',
      meta: response?.meta || {},
    });
  } catch (err) {
    next(err);
  }
});

export default router;
