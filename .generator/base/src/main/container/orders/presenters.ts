import { container } from 'tsyringe'
import { OrdersPresenter } from '@/infra/fastify/presenters/orders/orders'
import type { PresenterFactory } from '@/infra/fastify/types'

container.register<PresenterFactory<OrdersPresenter>>('OrdersPresenter', {
  useValue: (request, reply) => new OrdersPresenter(request, reply),
})
