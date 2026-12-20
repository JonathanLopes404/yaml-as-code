import type { PaginatedData } from '@core/types/pagination'
import type { UserSummaryDTO } from '@users/dtos/user-summary'
import type { EmailAlreadyInUse } from '@users/errors/email-already-in-use'
import type { UserNotFound } from '@users/errors/user-not-found'
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Result } from 'neverthrow'
import { HttpResponseHelper } from '@/infra/fastify/helpers/response'

/** Turns what each UsersController method gets into an HTTP response. */
export class UsersPresenter {
  private readonly http: HttpResponseHelper

  constructor(request: FastifyRequest, reply: FastifyReply) {
    this.http = new HttpResponseHelper(reply, request)
  }

  /** Create a user. */
  create(result: Result<number, Error>) {
    return result.match(
      (value) => this.http.created(value),
      (error) =>
        this.http.fromResultError(error, {
          EmailAlreadyInUse: (error: EmailAlreadyInUse) =>
            this.http.conflict(error.message),

          DEFAULT: () => this.http.serverError(),
        }),
    )
  }

  /** List the users, one page at a time. */
  list(result: Result<PaginatedData<UserSummaryDTO>, Error>) {
    return result.match(
      (value) => this.http.okWithPagination(value),
      (error) =>
        this.http.fromResultError(error, {
          DEFAULT: () => this.http.serverError(),
        }),
    )
  }

  /** Show one user. */
  show(result: Result<UserSummaryDTO, Error>) {
    return result.match(
      (value) => this.http.ok(value),
      (error) =>
        this.http.fromResultError(error, {
          UserNotFound: (error: UserNotFound) =>
            this.http.notFound(error.message),

          DEFAULT: () => this.http.serverError(),
        }),
    )
  }
}
