// backend/src/routes/chat.routes.js
import { Router } from 'express';
import requireAuth from '../middlewares/requireAuth.js';
import validate from '../middlewares/validate.js';
import { validateChatPrompt } from '../utils/validators.js';
import { complete } from '../controllers/chat.controller.js';

const router = Router();

router.use('/api/v1', requireAuth);
router.post('/api/v1/complete', validate({ body: validateChatPrompt }), complete);

export default router;
