import { Router } from 'express';

const router = Router();

// GET /api/session-demo -> incrementa contador na sessão
router.get('/session-demo', (req, res) => {
  req.session.visits = (req.session.visits || 0) + 1;
  res.json({
    sessionId: req.sessionID || null,
    visits: req.session.visits,
    cookieExpires: req.session.cookie?.expires || null,
  });
});

export default router;
