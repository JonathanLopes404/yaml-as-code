import { AsyncLocalStorage } from 'node:async_hooks'
import type { Kysely } from 'kysely'
import type { Database } from '@/infra/kysely/types'
import type { TransactionContext } from './types'

/**
 * The transaction of the running call, kept in an `AsyncLocalStorage`: the
 * repositories ask it for their connection, so they join the transaction
 * without receiving it as an argument.
 */
export class KyselyTransactionContext {
  private static readonly storage = new AsyncLocalStorage<TransactionContext>()

  static run<T>(context: TransactionContext, callback: () => T): T {
    return KyselyTransactionContext.storage.run(context, callback)
  }

  static requireOutsideTransaction(): void {
    const context = KyselyTransactionContext.storage.getStore()

    if (!context) {
      return
    }

    if (!context.active) {
      throw new Error('Transaction context is already closed')
    }

    throw new Error('Nested transactions are not supported')
  }

  /** The transaction when one is running, else the database itself. */
  static resolve(database: Kysely<Database>): Kysely<Database> {
    const context = KyselyTransactionContext.storage.getStore()

    if (!context) {
      return database
    }

    if (!context.active) {
      throw new Error('Transaction context is already closed')
    }

    if (context.database !== database) {
      throw new Error('Transaction belongs to another database connection')
    }

    return context.transaction
  }
}
