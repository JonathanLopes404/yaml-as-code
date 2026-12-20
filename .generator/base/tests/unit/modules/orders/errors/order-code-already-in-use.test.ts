import { describe, expect, it } from 'vitest'
import { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'

describe('OrderCodeAlreadyInUse', () => {
  describe('constructor', () => {
    it('is an Error with a readable message', () => {
      // Arrange
      // Act
      const error = new OrderCodeAlreadyInUse()

      // Assert
      expect(error).toBeInstanceOf(Error)
      expect(error.name).toBe('OrderCodeAlreadyInUse')
      expect(error.message).toBe('Order code already in use')
    })
  })
})
