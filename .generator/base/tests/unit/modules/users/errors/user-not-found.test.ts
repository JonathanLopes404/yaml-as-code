import { describe, expect, it } from 'vitest'
import { UserNotFound } from '@users/errors/user-not-found'

describe('UserNotFound', () => {
  describe('constructor', () => {
    it('is an Error with a readable message', () => {
      // Arrange
      // Act
      const error = new UserNotFound()

      // Assert
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('UserNotFound')
      expect(error.message).toBe('User not found')
    })
  })
})
