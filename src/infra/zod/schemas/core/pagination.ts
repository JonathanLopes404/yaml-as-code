import { z } from 'zod'

export const paginationSchema = z.strictObject({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe('Page number, starting at 1.'),

  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe('How many items a page holds.'),
})
