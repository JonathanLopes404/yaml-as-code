import type { Kysely } from 'kysely'
import { container } from 'tsyringe'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '@/infra/fastify'
import ordersRoutes from '@/infra/fastify/routes/v1/orders/orders.routes'
import { DatabaseToken } from '@/infra/kysely/database'
import type { Database } from '@/infra/kysely/types'
import '@/main/container'
import { createTestDatabase, resetDatabase } from '@tests/helpers/database'
import { UserRole } from '@users/enums/user-role'

describe('orders routes', () => {
  let database: Kysely<Database>
  let app: ReturnType<typeof createApp>
  let userId: number
  let tagIds: number[]

  const payload = () => ({
    code: 'ORD-00000001',
    total: '19.90',
    userId,
    tagIds,
  })

  beforeAll(async () => {
    database = await createTestDatabase()
    container.registerInstance(DatabaseToken, database)
    app = createApp()
    await app.register(ordersRoutes, { prefix: '/v1/orders' })
  })

  beforeEach(async () => {
    await resetDatabase(database)

    const user = await database
      .insertInto('users.users')
      .values({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        passwordHash: 'hash',
        role: UserRole.MEMBER,
      })
      .returning('id')
      .executeTakeFirstOrThrow()

    userId = user.id

    const tags = await database
      .insertInto('orders.tags')
      .values([{ label: 'gift' }, { label: 'urgent' }])
      .returning('id')
      .execute()

    tagIds = tags.map((tag) => tag.id)
  })

  afterAll(async () => {
    await app.close()
    await database.destroy()
  })

  describe('POST /v1/orders', () => {
    it('places the order with its tags and answers 201 with its id', async () => {
      // Arrange
      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: payload(),
      })

      // Assert
      expect(response.statusCode).toBe(201)
      expect(response.json()).toEqual({ ok: true, data: 1 })

      const links = await database
        .selectFrom('orders.orderTags')
        .select(['orderId', 'tagId'])
        .orderBy('tagId')
        .execute()

      expect(links).toEqual(tagIds.map((tagId) => ({ orderId: 1, tagId })))
    })

    it('places an order without tags when tagIds is left out', async () => {
      // Arrange
      const { tagIds: _tagIds, ...withoutTags } = payload()

      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: withoutTags,
      })

      // Assert
      expect(response.statusCode).toBe(201)
    })

    it('answers 404 when the user does not exist', async () => {
      // Arrange
      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: { ...payload(), userId: 999 },
      })

      // Assert
      expect(response.statusCode).toBe(404)
    })

    it('answers 404 when a tag does not exist', async () => {
      // Arrange
      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: { ...payload(), tagIds: [999] },
      })

      // Assert
      expect(response.statusCode).toBe(404)
    })

    it('answers 409 when the code is already in use', async () => {
      // Arrange
      await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: payload(),
      })

      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: payload(),
      })

      // Assert
      expect(response.statusCode).toBe(409)
    })

    it('answers 400 for a total with too many decimal places or too many tags', async () => {
      // Arrange
      // Act
      const decimals = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: { ...payload(), total: '19.999' },
      })

      const tags = await app.inject({
        method: 'POST',
        url: '/v1/orders',
        payload: {
          ...payload(),
          tagIds: Array.from({ length: 11 }, (_, i) => i + 1),
        },
      })

      // Assert
      expect(decimals.statusCode).toBe(400)
      expect(tags.statusCode).toBe(400)
    })
  })
})
