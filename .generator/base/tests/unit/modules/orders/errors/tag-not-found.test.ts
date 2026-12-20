import { describe, expect, it } from 'vitest'
import { TagNotFound } from '@orders/errors/tag-not-found'

describe('TagNotFound', () => {
  describe('constructor', () => {
    it('is an Error with a readable message', () => {
      // Arrange
      // Act
      const error = new TagNotFound()

      // Assert
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('TagNotFound')
      expect(error.message).toBe('Tag not found')
    })
  })
})
