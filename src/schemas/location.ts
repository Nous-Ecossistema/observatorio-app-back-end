import { z } from 'zod'
import { checkGps } from './validators/gps'

export const updateLocationSchema = z
  .object({
    location: z.string().trim().max(255).nullable().optional(),
    latitude: z.number().finite().min(-90).max(90).nullable().optional(),
    longitude: z.number().finite().min(-180).max(180).nullable().optional(),
    accuracy: z.number().finite().min(0).max(100000).nullable().optional(),
    expected_revision: z.number().int().min(1),
  })
  .superRefine(checkGps)
export type UpdateLocationDTO = z.infer<typeof updateLocationSchema>
