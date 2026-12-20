import { toError } from '@core/helpers/errors'
import type { Transaction } from '@core/ports/transaction'
import type { ControlledTransaction, Kysely } from 'kysely'
import { err, type Result, ResultAsync } from 'neverthrow'
import type { Database } from '@/infra/kysely/types'
import { KyselyTransactionContext } from './context'
import type { TransactionContext } from './types'

export class KyselyTransaction implements Transaction {
  constructor(private readonly database: Kysely<Database>) {}

  execute<T, E>(callback: () => ResultAsync<T, E>): ResultAsync<T, E | Error> {
    return ResultAsync.fromPromise(this.run(callback), toError).andThen(
      (result) => result,
    )
  }

  private async run<T, E>(
    callback: () => ResultAsync<T, E>,
  ): Promise<Result<T, E | Error>> {
    KyselyTransactionContext.requireOutsideTransaction()
    const transaction = await this.database.startTransaction().execute()
    const context: TransactionContext = {
      database: this.database,
      transaction,
      active: true,
    }

    const result = await this.invoke(context, callback)

    if (result.isErr()) {
      return this.rollback(transaction, result.error)
    }

    try {
      await transaction.commit().execute()

      return result
    } catch (error) {
      return this.rollback(transaction, toError(error))
    }
  }

  private async invoke<T, E>(
    context: TransactionContext,
    callback: () => ResultAsync<T, E>,
  ): Promise<Result<T, E | Error>> {
    try {
      return await KyselyTransactionContext.run(context, callback)
    } catch (error) {
      return err(toError(error))
    } finally {
      context.active = false
    }
  }

  private async rollback<E>(
    transaction: ControlledTransaction<Database>,
    failure: E,
  ): Promise<Result<never, E | Error>> {
    try {
      await transaction.rollback().execute()

      return err(failure)
    } catch (error) {
      return err(
        new AggregateError(
          [failure, toError(error)],
          'Transaction rollback failed',
        ),
      )
    }
  }
}
