/**
 * backend/src/middlewares/requireAuth.js
 * Middleware que exige usuário autenticado na sessão.
 */
export default function requireAuth(req, res, next) {
  // Sessão deve ter sido montada no index.js antes das rotas
  if (!req.session) {
    return res.status(500).json({
      error: 'SESSION_NOT_CONFIGURED',
      message:
        'A sessão não está habilitada antes desta rota. Garanta que express-session foi montado no index.js antes das rotas.',
    });
  }

  const user = req.session.user;
  if (!user) {
    return res.status(401).json({
      error: 'UNAUTHENTICATED',
      message: 'Faça login para continuar.',
    });
  }

  // Injeta o usuário para uso nas rotas/controladores
  req.user = user;
  res.locals.user = user;
  return next();
}
