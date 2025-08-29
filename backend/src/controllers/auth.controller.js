// backend/src/controllers/auth.controller.js
import User from '../models/User.js';
import { hashPassword, verifyPassword } from '../utils/hash.js';

function toPublicUser(u) {
  return { id: String(u._id), name: u.name, email: u.email, createdAt: u.createdAt };
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;
    const exists = await User.findOne({ email });
    if (exists) {
      const err = new Error('Email já cadastrado');
      err.status = 409;
      throw err;
    }
    const passwordHash = await hashPassword(password);
    const user = await User.create({ name, email, passwordHash });
    req.session.user = toPublicUser(user);
    res.status(201).json({ user: req.session.user });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      const e = new Error('Credenciais inválidas');
      e.status = 401;
      throw e;
    }
    
    // Regenerate session ID to prevent session fixation attacks
    req.session.regenerate((err) => {
      if (err) {
        const error = new Error('Falha ao criar sessão');
        error.status = 500;
        return next(error);
      }
      
      req.session.user = toPublicUser(user);
      res.json({ user: req.session.user });
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res) {
  res.json({ user: req.session.user || null });
}

export async function logout(req, res, next) {
  try {
    req.session.destroy((err) => {
      if (err) {
        const error = new Error('Falha ao encerrar sessão');
        error.status = 500;
        return next(error);
      }
      
      res.clearCookie('sid'); // Clear the session cookie
      res.json({ ok: true, message: 'Logout realizado com sucesso' });
    });
  } catch (err) {
    next(err);
  }
}
