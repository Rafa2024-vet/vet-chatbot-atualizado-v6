// backend/src/models/Pet.js
import mongoose from 'mongoose';

const PetSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    species: { type: String, required: true, enum: ['dog', 'cat', 'bird', 'other'] },
    age: { type: Number, min: 0, max: 100 },
    breed: { type: String, trim: true, maxlength: 120 },
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
);

PetSchema.index({ owner: 1, name: 1 });

export default mongoose.model('Pet', PetSchema);
