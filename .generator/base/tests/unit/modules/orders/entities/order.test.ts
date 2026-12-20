import { describe, expect, it } from 'vitest'
import { Order } from '@/modules/orders/entities/order'

describe('Order', () => {
  const props = {
    code: 'sample',
    total: '10.50',
    note: null,
    userId: 1,
  }

  describe('create', () => {
    it('starts without an id', () => {
      // Arrange
      // Act
      const entity = Order.create(props)

      // Assert
      expect(entity.id).toBeUndefined()
      expect(entity.code).toEqual('sample')
      expect(entity.total).toEqual('10.50')
      expect(entity.note).toEqual(null)
      expect(entity.userId).toEqual(1)
    })
  })
})
