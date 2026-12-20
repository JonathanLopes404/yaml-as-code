import type { z } from 'zod'
import type { linkOrderTagsSchema } from '@/infra/zod/schemas/orders/link-order-tags'

/** Which tags to put on which order. */
export type LinkOrderTagsDTO = z.infer<typeof linkOrderTagsSchema>
