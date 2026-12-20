import type { Kysely, Transaction } from 'kysely'
import type { Database } from '@/infra/kysely/types'

export interface TransactionContext {
  database: Kysely<Database>
  transaction: Transaction<Database>
  active: boolean
}
