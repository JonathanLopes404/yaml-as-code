import type { ResultAsync } from 'neverthrow'

export const TransactionToken = Symbol('Transaction')

/** Runs database operations atomically, committing when the callback succeeds and rolling back when it fails. Nested transactions are not supported. */
export interface Transaction {
  /** Run a callback inside one database transaction. */
  execute<T, E>(callback: () => ResultAsync<T, E>): ResultAsync<T, E | Error>
}
