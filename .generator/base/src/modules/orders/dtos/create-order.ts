import type { z } from 'zod'
import type { createOrderSchema } from '@/infra/zod/schemas/orders/create-order'

/** What it takes to place an order. */
export type CreateOrderDTO = z.infer<typeof createOrderSchema>
