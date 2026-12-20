import { describe, expect, it } from 'vitest'
import { Tag } from '@/modules/orders/entities/tag'

describe('Tag', () => {
  const props = {
    label: 'sample',
  }

  describe('create', () => {
    it('starts without an id', () => {
      // Arrange
      // Act
      const entity = Tag.create(props)

      // Assert
      expect(entity.id).toBeUndefined()
      expect(entity.label).toEqual('sample')
    })
  })
})
