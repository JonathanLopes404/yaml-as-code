import { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import { TagNotFound } from '@orders/errors/tag-not-found'
import { makeHttp } from '@tests/helpers/make-http'
import { UserNotFound } from '@users/errors/user-not-found'
import { err, ok } from 'neverthrow'
import { describe, expect, it } from 'vitest'
import { OrdersPresenter } from '@/infra/fastify/presenters/orders/orders'

function makeSut() {
  const { request, reply } = makeHttp()
  const sut = new OrdersPresenter(request, reply)

  return { sut, reply }
}

describe('OrdersPresenter', () => {
  describe('create', () => {
    it('answers 201 with the data when the use case succeeds', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = ok(1)

      // Act
      sut.create(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(201)
      expect(reply.send).toHaveBeenCalledWith({ ok: true, data: 1 })
    })

    it('answers 404 when the use case fails with UserNotFound', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new UserNotFound())

      // Act
      sut.create(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(404)
    })

    it('answers 404 when the use case fails with TagNotFound', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new TagNotFound())

      // Act
      sut.create(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(404)
    })

    it('answers 409 when the use case fails with OrderCodeAlreadyInUse', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new OrderCodeAlreadyInUse())

      // Act
      sut.create(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(409)
    })

    it('answers 500 when the use case fails in an unexpected way', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new Error('boom'))

      // Act
      sut.create(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(500)
      expect(reply.send).toHaveBeenCalledWith({
        ok: false,
        message: 'Internal server error',
      })
    })
  })
})
