import { z } from 'zod'

export function checkGps(
  data: { latitude?: number | null; longitude?: number | null },
  ctx: z.RefinementCtx,
): void {
  const hasLatitude = data.latitude !== undefined && data.latitude !== null
  const hasLongitude = data.longitude !== undefined && data.longitude !== null

  if (hasLatitude !== hasLongitude) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'latitude and longitude must both be provided or both be null/omitted',
      path: hasLatitude ? ['longitude'] : ['latitude'],
    })
  }
}
