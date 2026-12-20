import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { container } from 'tsyringe'
import { OrdersController } from '@/infra/fastify/controllers/orders/orders'
import { createOrderSchema } from '@/infra/zod/schemas/orders/create-order'

const ordersRoutes: FastifyPluginAsyncZod = async (app) => {
  const controller = container.resolve(OrdersController)

  app.post(
    '/',
    { schema: { body: createOrderSchema } },
    controller.create.bind(controller),
  )
}

export default ordersRoutes
