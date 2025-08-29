// backend/src/controllers/appointment.controller.js
import Appointment from '../models/Appointment.js';

function toInt(v, def) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}

// CREATE
export async function create(req, res) {
  const userId = req.user?._id || req.user?.id || req.session?.user?._id;
  const { petId, title, reason, date, notes } = req.body;

  const doc = await Appointment.create({
    user: userId,
    pet: petId,
    title,
    reason,
    date,
    notes,
  });

  return res.status(201).json({ appointment: doc });
}

// LIST (com paginação e filtros)
export async function list(req, res) {
  const userId = req.user?._id || req.user?.id || req.session?.user?._id;
  const page = toInt(req.query.page ?? 1, 1);
  const limit = toInt(req.query.limit ?? 20, 20);

  const q = { user: userId };

  if (req.query.petId) q.pet = req.query.petId;
  if (req.query.status) q.status = req.query.status;

  if (req.query.from || req.query.to) {
    q.date = {};
    if (req.query.from) q.date.$gte = new Date(req.query.from);
    if (req.query.to) q.date.$lte = new Date(req.query.to);
  }

  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Appointment.find(q).sort({ date: -1 }).skip(skip).limit(limit).lean(),
    Appointment.countDocuments(q),
  ]);

  return res.json({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    items,
  });
}

// GET BY ID
export async function getOne(req, res) {
  const userId = req.user?._id || req.user?.id || req.session?.user?._id;

  const doc = await Appointment.findOne({
    _id: req.params.id,
    user: userId,
  }).lean();

  if (!doc) {
    return res.status(404).json({ error: 'NOT_FOUND', message: 'Appointment not found' });
  }

  return res.json({ appointment: doc });
}

// UPDATE
export async function update(req, res) {
  const userId = req.user?._id || req.user?.id || req.session?.user?._id;

  const doc = await Appointment.findOneAndUpdate(
    { _id: req.params.id, user: userId },
    { $set: req.body },
    { new: true },
  );

  if (!doc) {
    return res.status(404).json({ error: 'NOT_FOUND', message: 'Appointment not found' });
  }

  return res.json({ appointment: doc });
}

// DELETE
export async function remove(req, res) {
  const userId = req.user?._id || req.user?.id || req.session?.user?._id;

  const doc = await Appointment.findOneAndDelete({ _id: req.params.id, user: userId });

  if (!doc) {
    return res.status(404).json({ error: 'NOT_FOUND', message: 'Appointment not found' });
  }

  return res.json({ deleted: true, id: req.params.id });
}
