import { describe, expect, it } from 'vitest'
import { EmailAlreadyInUse } from '@users/errors/email-already-in-use'

describe('EmailAlreadyInUse', () => {
  describe('constructor', () => {
    it('is an Error with a readable message', () => {
      // Arrange
      // Act
      const error = new EmailAlreadyInUse()

      // Assert
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('EmailAlreadyInUse')
      expect(error.message).toBe('Email already in use')
    })
  })
})
