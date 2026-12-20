import type { PaginatedData } from '@core/types/pagination'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { ErrorResponseHandlers } from '../types'

/** The answers a presenter gives. Each one sends through the reply. */
export class HttpResponseHelper {
  constructor(
    private readonly reply: FastifyReply,
    private readonly request: FastifyRequest,
  ) {}

  ok<T>(data: T) {
    return this.reply.code(200).send({ ok: true, data })
  }

  okWithPagination<T>({ data, pagination }: PaginatedData<T>) {
    return this.reply.code(200).send({ ok: true, data, pagination })
  }

  created<T>(data: T) {
    return this.reply.code(201).send({ ok: true, data })
  }

  badRequest(message: string) {
    return this.reply.code(400).send({ ok: false, message })
  }

  notFound(message: string) {
    return this.reply.code(404).send({ ok: false, message })
  }

  conflict(message: string) {
    return this.reply.code(409).send({ ok: false, message })
  }

  serverError() {
    return this.reply
      .code(500)
      .send({ ok: false, message: 'Internal server error' })
  }

  /**
   * Picks the handler named like the class of the error. An error without one
   * is logged and goes to `DEFAULT`.
   */
  fromResultError(error: Error, handlers: ErrorResponseHandlers) {
    const name = error.constructor.name
    const handler = Object.hasOwn(handlers, name) ? handlers[name] : undefined

    if (handler) {
      return handler(error as never)
    }

    this.request.log.error({ err: error }, 'Unhandled error')

    return handlers.DEFAULT(error)
  }
}
