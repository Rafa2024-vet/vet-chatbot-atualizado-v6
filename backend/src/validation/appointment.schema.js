// backend/src/validation/appointment.schema.js
import { z } from 'zod';

const objectId = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

export const createAppointment = {
  body: z.object({
    petId: objectId,
    title: z.string().min(3).max(120),
    reason: z.string().max(500).optional(),
    date: z.coerce.date(), // aceita string/ISO e converte para Date
    notes: z.string().max(2000).optional(),
  }),
};

export const listAppointments = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20).optional(),
    petId: objectId.optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  }),
};

export const getById = {
  params: z.object({ id: objectId }),
};

export const updateAppointment = {
  params: z.object({ id: objectId }),
  body: z
    .object({
      title: z.string().min(3).max(120).optional(),
      reason: z.string().max(500).optional(),
      date: z.coerce.date().optional(),
      status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
      notes: z.string().max(2000).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided',
      path: ['body'],
    }),
};

export const removeAppointment = {
  params: z.object({ id: objectId }),
};
