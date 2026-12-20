import type { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import type { TagNotFound } from '@orders/errors/tag-not-found'
import type { UserNotFound } from '@users/errors/user-not-found'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Result } from 'neverthrow'
import { HttpResponseHelper } from '@/infra/fastify/helpers/response'

/** Turns what each OrdersController method gets into an HTTP response. */
export class OrdersPresenter {
  private readonly http: HttpResponseHelper

  constructor(request: FastifyRequest, reply: FastifyReply) {
    this.http = new HttpResponseHelper(reply, request)
  }

  /** Place an order. */
  create(result: Result<number, Error>) {
    return result.match(
      (value) => this.http.created(value),
      (error) =>
        this.http.fromResultError(error, {
          UserNotFound: (error: UserNotFound) =>
            this.http.notFound(error.message),

          TagNotFound: (error: TagNotFound) =>
            this.http.notFound(error.message),

          OrderCodeAlreadyInUse: (error: OrderCodeAlreadyInUse) =>
            this.http.conflict(error.message),

          DEFAULT: () => this.http.serverError(),
        }),
    )
  }
}
