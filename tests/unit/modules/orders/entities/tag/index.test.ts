import { Tag } from '@orders/entities/tag'
import { describe, expect, it } from 'vitest'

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
