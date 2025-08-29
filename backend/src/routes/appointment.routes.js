// backend/src/routes/appointment.routes.js
import { Router } from 'express';
import requireAuth from '../middlewares/requireAuth.js';
import validate from '../middlewares/validate.js';
import {
  createAppointment,
  listAppointments,
  getById,
  updateAppointment,
  removeAppointment,
} from '../validation/appointment.schema.js';
import {
  create,
  list,
  getOne,
  update,
  remove,
} from '../controllers/appointment.controller.js';

const router = Router();

// Tudo protegido por sessão
router.use(requireAuth);

// Criar
router.post('/', validate(createAppointment), create);

// Listar (paginação e filtros)
router.get('/', validate(listAppointments), list);

// Obter por id
router.get('/:id', validate(getById), getOne);

// Atualizar
router.patch('/:id', validate(updateAppointment), update);

// Remover
router.delete('/:id', validate(removeAppointment), remove);

export default router;
