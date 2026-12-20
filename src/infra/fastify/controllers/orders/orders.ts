import type { CreateOrderDTO } from '@orders/dtos/create-order'
import { CreateOrderUseCase } from '@orders/use-cases/create-order'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { inject, injectable } from 'tsyringe'
import type { OrdersPresenter } from '@/infra/fastify/presenters/orders/orders'
import type { PresenterFactory } from '@/infra/fastify/types'

/** HTTP endpoints to manage orders. */
@injectable()
export class OrdersController {
  constructor(
    @inject(CreateOrderUseCase)
    private readonly createOrderUseCase: CreateOrderUseCase,
    @inject('OrdersPresenter')
    private readonly makePresenter: PresenterFactory<OrdersPresenter>,
  ) {}

  /** Place an order. */
  async create(
    request: FastifyRequest<{ Body: CreateOrderDTO }>,
    reply: FastifyReply,
  ) {
    const presenter = this.makePresenter(request, reply)
    const result = await this.createOrderUseCase.execute(request.body)

    return presenter.create(result)
  }
}
