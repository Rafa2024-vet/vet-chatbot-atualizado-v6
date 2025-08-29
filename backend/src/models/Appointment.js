// backend/src/models/Appointment.js
import mongoose from 'mongoose';

const { Schema } = mongoose;

const AppointmentSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    pet: { type: Schema.Types.ObjectId, ref: 'Pet', required: true, index: true },

    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    reason: { type: String, trim: true, maxlength: 500 },
    date: { type: Date, required: true, index: true },

    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    notes: { type: String, trim: true, maxlength: 2000 },
  },
  { timestamps: true },
);

// Índices auxiliares para consultas por usuário/data
AppointmentSchema.index({ user: 1, date: -1 });

export default mongoose.model('Appointment', AppointmentSchema);
