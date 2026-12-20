import { User } from '@users/entities/user'
import { UserRole } from '@users/enums/user-role'
import { describe, expect, it } from 'vitest'

describe('User', () => {
  const props = {
    name: 'sample',
    email: 'user@example.com',
    passwordHash: 'sample',
    role: UserRole.ADMIN,
    birthDate: null,
  }

  describe('create', () => {
    it('starts without an id', () => {
      // Arrange
      // Act
      const entity = User.create(props)

      // Assert
      expect(entity.id).toBeUndefined()
      expect(entity.name).toEqual('sample')
      expect(entity.email).toEqual('user@example.com')
      expect(entity.passwordHash).toEqual('sample')
      expect(entity.role).toEqual(UserRole.ADMIN)
      expect(entity.birthDate).toEqual(null)
    })
  })
})
