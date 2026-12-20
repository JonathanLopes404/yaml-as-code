import { createTestDatabase, resetDatabase } from '@tests/helpers/database'
import { User } from '@users/entities/user'
import { UserRole } from '@users/enums/user-role'
import { EmailAlreadyInUse } from '@users/errors/email-already-in-use'
import type { Kysely } from 'kysely'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Database } from '@/infra/kysely/types'
import { KyselyUsersRepository } from '@/infra/repositories/kysely/users/users'

describe('KyselyUsersRepository', () => {
  let database: Kysely<Database>
  let sut: KyselyUsersRepository

  beforeAll(async () => {
    database = await createTestDatabase()
  })

  beforeEach(async () => {
    await resetDatabase(database)
    sut = new KyselyUsersRepository(database)
  })

  afterAll(async () => {
    await database.destroy()
  })

  const newEntity = () => {
    return User.create({
      name: 'sample',
      email: 'user@example.com',
      passwordHash: 'sample',
      role: UserRole.ADMIN,
      birthDate: null,
    })
  }

  describe('save', () => {
    it('inserts a new User and returns it with its id', async () => {
      // Arrange
      const entity = newEntity()

      // Act
      const result = await sut.save(entity)

      // Assert
      const saved = result._unsafeUnwrap()

      expect(saved.id).toBeTypeOf('number')
      expect(saved.name).toEqual('sample')
      expect(saved.email).toEqual('user@example.com')
      expect(saved.passwordHash).toEqual('sample')
      expect(saved.role).toEqual(UserRole.ADMIN)
    })

    it('updates the User when it already has an id', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      const result = await sut.save(saved)

      // Assert
      expect(result._unsafeUnwrap().id).toBe(saved.id)
    })

    it('returns EmailAlreadyInUse when the unique value is already taken', async () => {
      // Arrange
      await sut.save(newEntity())

      // Act
      const result = await sut.save(newEntity())

      // Assert
      expect(result._unsafeUnwrapErr()).toBeInstanceOf(EmailAlreadyInUse)
    })
  })

  describe('findById', () => {
    it('returns the User that was saved', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      const result = await sut.findById(saved.id as number)

      // Assert
      expect(result._unsafeUnwrap()?.id).toBe(saved.id)
    })

    it('returns null when there is no such User', async () => {
      // Arrange
      // Act
      const result = await sut.findById(999_999)

      // Assert
      expect(result._unsafeUnwrap()).toBeNull()
    })
  })

  describe('exists', () => {
    it('tells whether the User is there', async () => {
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
    it('removes the User', async () => {
      // Arrange
      const saved = (await sut.save(newEntity()))._unsafeUnwrap()

      // Act
      await sut.delete(saved.id as number)

      // Assert
      expect((await sut.exists(saved.id as number))._unsafeUnwrap()).toBe(false)
    })
  })
})
