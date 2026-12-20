import { type Transaction, TransactionToken } from '@core/ports/transaction'
import type { CreateOrderDTO } from '@orders/dtos/create-order'
import { Order } from '@orders/entities/order'
import type { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import type { TagNotFound } from '@orders/errors/tag-not-found'
import type { OrdersRepository } from '@orders/repositories/orders'
import { OrdersRepositoryToken } from '@orders/repositories/orders'
import { UserNotFound } from '@users/errors/user-not-found'
import type { UsersRepository } from '@users/repositories/users'
import { UsersRepositoryToken } from '@users/repositories/users'
import type { ResultAsync } from 'neverthrow'
import { errAsync } from 'neverthrow'
import { inject, injectable } from 'tsyringe'

/** Places an order for a user, with its tags. */
@injectable()
export class CreateOrderUseCase {
  constructor(
    @inject(OrdersRepositoryToken)
    private readonly ordersRepository: OrdersRepository,
    @inject(UsersRepositoryToken)
    private readonly usersRepository: UsersRepository,
    @inject(TransactionToken) private readonly transaction: Transaction,
  ) {}

  execute(
    input: CreateOrderDTO,
  ): ResultAsync<
    number,
    UserNotFound | OrderCodeAlreadyInUse | TagNotFound | Error
  > {
    return this.usersRepository.findById(input.userId).andThen((user) =>
      user
        ? // The database refuses a duplicate code: `save` returns OrderCodeAlreadyInUse.
          this.transaction.execute(() => this.place(input))
        : errAsync(new UserNotFound()),
    )
  }

  /** The order and its tags, in one transaction: both are saved or neither. */
  private place(
    input: CreateOrderDTO,
  ): ResultAsync<number, TagNotFound | Error> {
    return this.ordersRepository
      .save(
        Order.create({
          code: input.code,
          total: input.total,
          note: input.note,
          userId: input.userId,
        }),
      )
      .andThen((order) =>
        this.ordersRepository
          .linkTags({ orderId: order.id as number, tagIds: input.tagIds })
          .map(() => order.id as number),
      )
  }
}
