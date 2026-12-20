import { makeHttp } from '@tests/helpers/make-http'
import type { UserSummaryDTO } from '@users/dtos/user-summary'
import { EmailAlreadyInUse } from '@users/errors/email-already-in-use'
import { UserNotFound } from '@users/errors/user-not-found'
import { err, ok } from 'neverthrow'
import { describe, expect, it } from 'vitest'
import { UsersPresenter } from '@/infra/fastify/presenters/users/users'

function makeSut() {
  const { request, reply } = makeHttp()
  const sut = new UsersPresenter(request, reply)

  return { sut, reply }
}

describe('UsersPresenter', () => {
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

    it('answers 409 when the use case fails with EmailAlreadyInUse', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new EmailAlreadyInUse())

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

  describe('list', () => {
    it('answers 200 with the data when the use case succeeds', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = ok({
        data: [],
        pagination: { currentPage: 1, pageSize: 20, hasNextPage: false },
      })

      // Act
      sut.list(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(200)
      expect(reply.send).toHaveBeenCalledWith({
        ok: true,
        data: [],
        pagination: { currentPage: 1, pageSize: 20, hasNextPage: false },
      })
    })

    it('answers 500 when the use case fails in an unexpected way', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new Error('boom'))

      // Act
      sut.list(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(500)
      expect(reply.send).toHaveBeenCalledWith({
        ok: false,
        message: 'Internal server error',
      })
    })
  })

  describe('show', () => {
    it('answers 200 with the data when the use case succeeds', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = ok({} as UserSummaryDTO)

      // Act
      sut.show(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(200)
      expect(reply.send).toHaveBeenCalledWith({
        ok: true,
        data: {} as UserSummaryDTO,
      })
    })

    it('answers 404 when the use case fails with UserNotFound', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new UserNotFound())

      // Act
      sut.show(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(404)
    })

    it('answers 500 when the use case fails in an unexpected way', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const result = err(new Error('boom'))

      // Act
      sut.show(result)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(500)
      expect(reply.send).toHaveBeenCalledWith({
        ok: false,
        message: 'Internal server error',
      })
    })
  })
})
