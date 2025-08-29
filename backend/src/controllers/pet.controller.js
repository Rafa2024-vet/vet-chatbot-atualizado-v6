// backend/src/controllers/pet.controller.js
import Pet from '../models/Pet.js';

export async function createPet(req, res, next) {
  try {
    const data = { ...req.body, owner: req.user.id };
    const pet = await Pet.create(data);
    res.status(201).json({ pet });
  } catch (err) {
    next(err);
  }
}

export async function listPets(req, res, next) {
  try {
    const pets = await Pet.find({ owner: req.user.id }).sort({ createdAt: -1 });
    res.json({ pets });
  } catch (err) {
    next(err);
  }
}

export async function getPet(req, res, next) {
  try {
    const pet = await Pet.findOne({ _id: req.params.id, owner: req.user.id });
    if (!pet) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ pet });
  } catch (err) {
    next(err);
  }
}

export async function updatePet(req, res, next) {
  try {
    const pet = await Pet.findOneAndUpdate(
      { _id: req.params.id, owner: req.user.id },
      { $set: req.body },
      { new: true },
    );
    if (!pet) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ pet });
  } catch (err) {
    next(err);
  }
}

export async function deletePet(req, res, next) {
  try {
    const out = await Pet.deleteOne({ _id: req.params.id, owner: req.user.id });
    if (!out.deletedCount) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
