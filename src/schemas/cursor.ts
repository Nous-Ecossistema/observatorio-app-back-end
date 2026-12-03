import { z } from 'zod'

export const cursorPayloadSchema = z
  .object({
    createdAt: z.string().datetime({ offset: true }),
    id: z.number().int().positive(),
  })
  .strict()

export type CursorPayloadDTO = z.infer<typeof cursorPayloadSchema>
