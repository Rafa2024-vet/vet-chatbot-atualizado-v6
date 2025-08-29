// backend/src/routes/auth.routes.js
import { Router } from 'express';
import validate from '../middlewares/validate.js';
import requireAuth from '../middlewares/requireAuth.js';
import { validateLogin, validateRegister } from '../utils/validators.js';
import { login, register, me, logout } from '../controllers/auth.controller.js';

const router = Router();

router.post('/register', validate({ body: validateRegister }), register);
router.post('/login', validate({ body: validateLogin }), login);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, me);

export default router;
