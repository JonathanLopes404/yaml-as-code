import { z } from 'zod'

export const createOrderSchema = z.strictObject({
  code: z.string().length(12).describe('Public code of the order.'),

  total: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .describe('Total of the order, with up to two decimal places.'),

  note: z
    .string()
    .nullable()
    .default(null)
    .describe('What the user asked to be known about the order.'),

  userId: z.int().min(1).describe('Id of the user who places the order.'),

  tagIds: z
    .array(z.int().min(1))
    .max(10)
    .default([])
    .describe('Ids of the tags to put on the order.'),
})
