import { Order } from '@orders/entities/order'
import { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import { createTestDatabase, resetDatabase } from '@tests/helpers/database'
import type { Kysely } from 'kysely'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/infra/kysely/types'
import { KyselyOrdersRepository } from '@/infra/repositories/kysely/orders/orders'

describe('KyselyOrdersRepository', () => {
  let database: Kysely<Database>
  let sut: KyselyOrdersRepository

  beforeAll(async () => {
    database = await createTestDatabase()
  })

  beforeEach(async () => {
    await resetDatabase(database)
    sut = new KyselyOrdersRepository(database)
  })

  afterAll(async () => {
    await database.destroy()
  })

  const newEntity = () => {
    return Order.create({
      code: 'sample',
      total: '10.50',
      note: null,
      userId: 1,
    })
  }

  describe('save', () => {
    it('inserts a new Order and returns it with its id', async () => {
      // Arrange
      const entity = newEntity()

      // Act
      const result = await sut.save(entity)

      // Assert
      const saved = result._unsafeUnwrap()
      expect(saved.id).toBeTypeOf('number')
      expect(saved.code).toEqual('sample')
      expect(saved.total).toEqual('10.50')
      expect(saved.note).toEqual(null)
      expect(saved.userId).toEqual(1)
    })

    it('updates the Order when it already has an id', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      const result = await sut.save(saved)

      // Assert
      expect(result._unsafeUnwrap().id).toBe(saved.id)
    })

    it('returns OrderCodeAlreadyInUse when the unique value is already taken', async () => {
      // Arrange
      await sut.save(newEntity())

      // Act
      const result = await sut.save(newEntity())

      // Assert
      expect(result._unsafeUnwrapErr()).toBeInstanceOf(OrderCodeAlreadyInUse)
    })
  })

  describe('findById', () => {
    it('returns the Order that was saved', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      const result = await sut.findById(saved.id as number)

      // Assert
      expect(result._unsafeUnwrap()?.id).toBe(saved.id)
    })

    it('returns null when there is no such Order', async () => {
      // Arrange
      // Act
      const result = await sut.findById(999_999)

      // Assert
      expect(result._unsafeUnwrap()).toBeNull()
    })
  })

  describe('exists', () => {
    it('tells whether the Order is there', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      const found = await sut.exists(saved.id as number)
      const missing = await sut.exists(999_999)

      // Assert
      expect(found._unsafeUnwrap()).toBe(true)
      expect(missing._unsafeUnwrap()).toBe(false)
    })
  })

  describe('delete', () => {
    it('removes the Order', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      await sut.delete(saved.id as number)

      // Assert
      expect((await sut.exists(saved.id as number))._unsafeUnwrap()).toBe(false)
    })
  })

  describe('linkTags', () => {
    it.todo('write the cases of linkTags')
  })
})
