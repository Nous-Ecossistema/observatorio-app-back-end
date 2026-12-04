import { z } from 'zod'

export const mediaQuerySchema = z.object({
  variant: z.preprocess(
    (value) => (value === '' || value === null ? undefined : value),
    z.enum(['processed', 'thumbnail']).default('processed'),
  ),
})
export type MediaQueryDTO = z.infer<typeof mediaQuerySchema>
