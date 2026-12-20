import { createTestDatabase, resetDatabase } from '@tests/helpers/database'
import type { Kysely } from 'kysely'
import { errAsync, okAsync, ResultAsync } from 'neverthrow'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { KyselyTransaction } from '@/infra/kysely/transaction'
import { KyselyTransactionContext } from '@/infra/kysely/transaction/context'
import type { Database } from '@/infra/kysely/types'

describe('KyselyTransaction', () => {
  let database: Kysely<Database>
  let sut: KyselyTransaction

  beforeAll(async () => {
    database = await createTestDatabase()
  })

  beforeEach(async () => {
    await resetDatabase(database)
    sut = new KyselyTransaction(database)
  })

  afterAll(async () => {
    await database.destroy()
  })

  /** Inserts a tag through whatever connection the context gives. */
  const addTag = (label: string) =>
    ResultAsync.fromPromise(
      KyselyTransactionContext.resolve(database)
        .insertInto('orders.tags')
        .values({ label })
        .execute(),
      (error) => error as Error,
    )

  const labels = async () => {
    const rows = await database
      .selectFrom('orders.tags')
      .select('label')
      .execute()

    return rows.map((row) => row.label)
  }

  describe('execute', () => {
    it('commits what the callback did when it succeeds', async () => {
      // Arrange
      // Act
      const result = await sut.execute(() =>
        addTag('gift')
          .andThen(() => addTag('urgent'))
          .map(() => 'done'),
      )

      // Assert
      expect(result._unsafeUnwrap()).toBe('done')
      expect(await labels()).toEqual(['gift', 'urgent'])
    })

    it('rolls back everything when the callback fails, and gives the error', async () => {
      // Arrange
      const failure = new Error('stop')

      // Act
      const result = await sut.execute(() =>
        addTag('gift').andThen(() => errAsync(failure)),
      )

      // Assert
      expect(result._unsafeUnwrapErr()).toBe(failure)
      expect(await labels()).toEqual([])
    })

    it('refuses a transaction inside another one', async () => {
      // Arrange
      // Act
      const result = await sut.execute(() =>
        sut.execute(() => okAsync('inner')),
      )

      // Assert
      expect(result._unsafeUnwrapErr().message).toMatch(/nested/i)
    })
  })
})
