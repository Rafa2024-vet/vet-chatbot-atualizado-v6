// backend/src/routes/index.js
import { Router } from 'express';

// Sub-rotas da API
// (mantenha apenas as que você tem no projeto; as demais podem ser adicionadas depois)
import authRoutes from './auth.routes.js';
import petRoutes from './pet.routes.js';
import appointmentRoutes from './appointment.routes.js';
import chatRoutes from './chat.routes.js';

const router = Router();

/**
 * Raiz das rotas /api
 * Útil para um ping rápido e para ver a versão.
 */
router.get('/', (req, res) => {
  return res.json({
    ok: true,
    name: 'VetChatBot API',
    version: process.env.npm_package_version || '2.0.0',
    time: new Date().toISOString(),
  });
});

/**
 * Montagem dos módulos
 * Ex.: /api/auth, /api/pets, /api/appointments, /api/chat
 */
router.use('/auth', authRoutes);
router.use('/pets', petRoutes);
router.use('/appointments', appointmentRoutes);
router.use('/chat', chatRoutes);

/**
 * 404 para qualquer rota /api não atendida
 */
router.use((req, res) => {
  return res.status(404).json({
    error: 'NOT_FOUND',
    path: req.originalUrl,
    method: req.method,
  });
});

export default router;
