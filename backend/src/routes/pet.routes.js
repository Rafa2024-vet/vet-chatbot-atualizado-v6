// backend/src/routes/pet.routes.js
import { Router } from 'express';
import requireAuth from '../middlewares/requireAuth.js';
import validate from '../middlewares/validate.js';
import { validatePetCreate, validatePetUpdate } from '../utils/validators.js';
import { createPet, listPets, getPet, updatePet, deletePet } from '../controllers/pet.controller.js';

const router = Router();

router.use(requireAuth);

router.get('/', listPets);
router.post('/', validate({ body: validatePetCreate }), createPet);
router.get('/:id', getPet);
router.patch('/:id', validate({ body: validatePetUpdate }), updatePet);
router.delete('/:id', deletePet);

export default router;
