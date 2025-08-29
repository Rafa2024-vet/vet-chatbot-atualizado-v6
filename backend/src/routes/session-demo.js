// backend/src/routes/session-demo.js
import { Router } from 'express';

const router = Router();

/**
 * GET /api/session-demo/hit
 * Cria (ou incrementa) uma sessão simples.
 */
router.get('/hit', (req, res) => {
  if (!req.session) {
    return res.status(500).json({
      error: 'SESSION_NOT_CONFIGURED',
      message: 'A sessão não está habilitada antes desta rota. Garanta que express-session seja montado antes das rotas.',
    });
  }
  req.session.views = (req.session.views || 0) + 1;
  res.json({
    message: 'ok',
    views: req.session.views,
    sessionId: req.sessionID,
  });
});

/**
 * GET /api/session-demo/destroy
 * Destroi a sessão atual.
 */
router.get('/destroy', (req, res) => {
  if (!req.session) {
    return res.status(500).json({
      error: 'SESSION_NOT_CONFIGURED',
      message: 'A sessão não está habilitada antes desta rota.',
    });
  }
  const prev = req.sessionID;
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'DESTROY_FAILED', details: String(err) });
    res.json({ destroyed: true, previousSessionId: prev });
  });
});

export default router;
