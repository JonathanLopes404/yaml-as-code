import type { Kysely } from 'kysely'
import { container } from 'tsyringe'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '@/infra/fastify'
import usersRoutes from '@/infra/fastify/routes/v1/users/users.routes'
import { DatabaseToken } from '@/infra/kysely/database'
import type { Database } from '@/infra/kysely/types'
import '@/main/container'
import { createTestDatabase, resetDatabase } from '@tests/helpers/database'

const newUser = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'correct horse',
}

describe('users routes', () => {
  let database: Kysely<Database>
  let app: ReturnType<typeof createApp>

  beforeAll(async () => {
    database = await createTestDatabase()
    container.registerInstance(DatabaseToken, database)
    app = createApp()
    // No port is opened: requests go straight into the app with `inject`.
    await app.register(usersRoutes, { prefix: '/v1/users' })
  })

  beforeEach(async () => {
    await resetDatabase(database)
  })

  afterAll(async () => {
    await app.close()
    await database.destroy()
  })

  describe('POST /v1/users', () => {
    it('creates the user and answers 201 with its id', async () => {
      // Arrange
      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/users',
        payload: newUser,
      })

      // Assert
      expect(response.statusCode).toBe(201)
      expect(response.json()).toEqual({ ok: true, data: 1 })

      const row = await database
        .selectFrom('users.users')
        .selectAll()
        .executeTakeFirstOrThrow()

      expect(row.email).toBe('ada@example.com')
      expect(row.role).toBe('member')
      expect(row.passwordHash).not.toContain('correct horse')
    })

    it('answers 409 when the e-mail is already in use', async () => {
      // Arrange
      await app.inject({ method: 'POST', url: '/v1/users', payload: newUser })

      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/users',
        payload: newUser,
      })

      // Assert
      expect(response.statusCode).toBe(409)
      expect(response.json()).toEqual({
        ok: false,
        message: 'Email already in use',
      })
    })

    it('answers 400 when the body is not valid', async () => {
      // Arrange
      // Act
      const response = await app.inject({
        method: 'POST',
        url: '/v1/users',
        payload: { ...newUser, password: 'short' },
      })

      // Assert
      expect(response.statusCode).toBe(400)
    })
  })

  describe('GET /v1/users', () => {
    const create = (email: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/users',
        payload: { ...newUser, email },
      })

    it('lists one page of users, without the password hash', async () => {
      // Arrange
      await create('a@example.com')
      await create('b@example.com')
      await create('c@example.com')

      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/v1/users?page=2&pageSize=2',
      })

      // Assert
      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({
        ok: true,
        data: [
          {
            id: 3,
            name: 'Ada Lovelace',
            email: 'c@example.com',
            role: 'member',
          },
        ],
        pagination: { currentPage: 2, pageSize: 2, hasNextPage: false },
      })
    })

    it('uses the defaults of the query when it has none', async () => {
      // Arrange
      // Act
      const response = await app.inject({ method: 'GET', url: '/v1/users' })

      // Assert
      expect(response.statusCode).toBe(200)
      expect(response.json().pagination).toMatchObject({
        currentPage: 1,
        pageSize: 20,
      })
    })

    it('answers 400 when the query is not valid', async () => {
      // Arrange
      // Act
      const response = await app.inject({
        method: 'GET',
        url: '/v1/users?pageSize=1000',
      })

      // Assert
      expect(response.statusCode).toBe(400)
    })
  })

  describe('GET /v1/users/:userId', () => {
    it('shows the user', async () => {
      // Arrange
      await app.inject({ method: 'POST', url: '/v1/users', payload: newUser })

      // Act
      const response = await app.inject({ method: 'GET', url: '/v1/users/1' })

      // Assert
      expect(response.statusCode).toBe(200)
      expect(response.json().data).toEqual({
        id: 1,
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        role: 'member',
      })
    })

    it('answers 404 when there is no such user', async () => {
      // Arrange
      // Act
      const response = await app.inject({ method: 'GET', url: '/v1/users/99' })

      // Assert
      expect(response.statusCode).toBe(404)
    })

    it('answers 400 when the id is not a number', async () => {
      // Arrange
      // Act
      const response = await app.inject({ method: 'GET', url: '/v1/users/abc' })

      // Assert
      expect(response.statusCode).toBe(400)
    })
  })
})
