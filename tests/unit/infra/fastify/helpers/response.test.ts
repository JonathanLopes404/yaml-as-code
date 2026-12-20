import { makeHttp } from '@tests/helpers/make-http'
import { describe, expect, it } from 'vitest'
import { HttpResponseHelper } from '@/infra/fastify/helpers/response'

class Taken extends Error {}
class Gone extends Error {}

function makeSut() {
  const { request, reply } = makeHttp()
  const sut = new HttpResponseHelper(reply, request)

  return { sut, request, reply }
}

describe('HttpResponseHelper', () => {
  describe('fromResultError', () => {
    it('uses the handler named like the class of the error', () => {
      // Arrange
      const { sut, reply } = makeSut()
      const handlers = {
        Taken: (error: Taken) => sut.conflict(error.message),
        DEFAULT: () => sut.serverError(),
      }

      // Act
      sut.fromResultError(new Taken('in use'), handlers)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(409)
      expect(reply.send).toHaveBeenCalledWith({ ok: false, message: 'in use' })
    })

    it('falls back to DEFAULT, and logs, for an error without a handler', () => {
      // Arrange
      const { sut, request, reply } = makeSut()
      const error = new Gone('x')
      const handlers = {
        Taken: (error: Taken) => sut.conflict(error.message),
        DEFAULT: () => sut.serverError(),
      }

      // Act
      sut.fromResultError(error, handlers)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(500)
      expect(request.log.error).toHaveBeenCalledWith(
        { err: error },
        'Unhandled error',
      )
    })

    it('does not mistake a property of Object for a handler', () => {
      // Arrange
      const { sut, reply } = makeSut()
      class Named extends Error {}
      Object.defineProperty(Named, 'name', { value: 'toString' })
      const handlers = { DEFAULT: () => sut.serverError() }

      // Act
      sut.fromResultError(new Named(), handlers)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(500)
    })
  })

  describe('answers', () => {
    it.each([
      ['ok', 200, 'data'],
      ['created', 201, 'data'],
    ] as const)('%s answers %i with the data', (method, status, data) => {
      // Arrange
      const { sut, reply } = makeSut()

      // Act
      sut[method](data)

      // Assert
      expect(reply.code).toHaveBeenCalledWith(status)
      expect(reply.send).toHaveBeenCalledWith({ ok: true, data })
    })

    it.each([
      ['badRequest', 400],
      ['notFound', 404],
      ['conflict', 409],
    ] as const)('%s answers %i with the message', (method, status) => {
      // Arrange
      const { sut, reply } = makeSut()

      // Act
      sut[method]('why')

      // Assert
      expect(reply.code).toHaveBeenCalledWith(status)
      expect(reply.send).toHaveBeenCalledWith({ ok: false, message: 'why' })
    })
  })
})
