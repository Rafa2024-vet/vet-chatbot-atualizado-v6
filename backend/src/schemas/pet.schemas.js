/**
 * backend/src/schemas/pet.schemas.js
 */
import { z } from 'zod';

export const CreatePetSchema = z.object({
  name: z.string().trim().min(1),
  species: z.enum(['dog', 'cat', 'other']).default('other'),
  breed: z.string().trim().optional(),
  birthdate: z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  weightKg: z.number().min(0).optional(),
  notes: z.string().trim().optional(),
});

export const UpdatePetSchema = CreatePetSchema.partial();
