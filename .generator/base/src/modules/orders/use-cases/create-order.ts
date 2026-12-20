import type { Transaction } from '@core/ports/transaction'
import { TransactionToken } from '@core/ports/transaction'
import type { CreateOrderDTO } from '@orders/dtos/create-order'
import type { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import type { TagNotFound } from '@orders/errors/tag-not-found'
import type { OrdersRepository } from '@orders/repositories/orders'
import { OrdersRepositoryToken } from '@orders/repositories/orders'
import type { UserNotFound } from '@users/errors/user-not-found'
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
    @inject(TransactionToken)
    private readonly transaction: Transaction,
  ) {}

  execute(
    input: CreateOrderDTO,
  ): ResultAsync<number, UserNotFound | OrderCodeAlreadyInUse | TagNotFound | Error> {
    // TODO: business rule
    return errAsync(new Error('CreateOrderUseCase is not implemented'))
  }
}
