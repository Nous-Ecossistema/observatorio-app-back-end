import { z } from 'zod'
import { checkGps } from './validators/gps'

const stripBlank = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

export const recordIdSchema = z.coerce.number().int().positive()
export type RecordIdDTO = z.infer<typeof recordIdSchema>

export const recordParamsSchema = z.object({
  id: recordIdSchema,
})
export type RecordParamsDTO = z.infer<typeof recordParamsSchema>

export const createRecordMetadataSchema = z
  .object({
    title: z.string().trim().max(80).optional(),
    description: z.string().trim().min(1).max(5000),
    category: z.string().trim().toLowerCase().min(1).max(32),
    date: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .refine((date) => !Number.isNaN(date.getTime()), {
        message: 'Invalid ISO datetime string',
      }),
    location: z.string().trim().max(255).nullable().optional(),
    latitude: z.number().finite().min(-90).max(90).nullable().optional(),
    longitude: z.number().finite().min(-180).max(180).nullable().optional(),
    accuracy: z.number().finite().min(0).max(100000).nullable().optional(),
  })
  .superRefine(checkGps)
export type CreateRecordMetadataDTO = z.infer<typeof createRecordMetadataSchema>

export const createRecordMultipartSchema = z.object({
  metadata: z
    .string()
    .min(1, 'metadata is required')
    .transform((raw, ctx): CreateRecordMetadataDTO => {
      let parsedJson: unknown
      try {
        parsedJson = JSON.parse(raw)
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'metadata must be valid JSON',
        })
        return z.NEVER
      }

      const result = createRecordMetadataSchema.safeParse(parsedJson)
      if (!result.success) {
        for (const issue of result.error.issues) {
          ctx.addIssue(issue)
        }
        return z.NEVER
      }

      return result.data
    }),
})
export type CreateRecordMultipartDTO = z.infer<typeof createRecordMultipartSchema>

export const listRecordsQuerySchema = z.object({
  q: z.preprocess(stripBlank, z.string().trim().optional()),
  category: z.preprocess(stripBlank, z.string().trim().toLowerCase().optional()),
  limit: z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z.coerce.number().int().min(1).max(100).default(30),
  ),
  cursor: z.preprocess(stripBlank, z.string().trim().optional()),
})
export type ListRecordsQueryDTO = z.infer<typeof listRecordsQuerySchema>
