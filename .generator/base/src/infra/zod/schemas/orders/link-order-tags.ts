import { z } from 'zod'

export const linkOrderTagsSchema = z.strictObject({
  orderId: z.int().min(1).describe('Id of the order.'),

  tagIds: z.array(z.int().min(1)).describe('Ids of the tags.'),
})
