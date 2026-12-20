import type { CreateUserDTO } from '@users/dtos/create-user'
import type { ListUsersDTO } from '@users/dtos/list-users'
import type { GetUserQuery } from '@users/queries/get-user'
import { GetUserQueryToken } from '@users/queries/get-user'
import type { ListUsersQuery } from '@users/queries/list-users'
import { ListUsersQueryToken } from '@users/queries/list-users'
import { CreateUserUseCase } from '@users/use-cases/create-user'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { inject, injectable } from 'tsyringe'
import type { UsersPresenter } from '@/infra/fastify/presenters/users/users'
import type { PresenterFactory } from '@/infra/fastify/types'

/** HTTP endpoints to manage users. */
@injectable()
export class UsersController {
  constructor(
    @inject(CreateUserUseCase)
    private readonly createUserUseCase: CreateUserUseCase,
    @inject(ListUsersQueryToken)
    private readonly listUsersQuery: ListUsersQuery,
    @inject(GetUserQueryToken)
    private readonly getUserQuery: GetUserQuery,
    @inject('UsersPresenter')
    private readonly makePresenter: PresenterFactory<UsersPresenter>,
  ) {}

  /** Create a user. */
  async create(
    request: FastifyRequest<{ Body: CreateUserDTO }>,
    reply: FastifyReply,
  ) {
    const presenter = this.makePresenter(request, reply)
    const result = await this.createUserUseCase.execute(request.body)

    return presenter.create(result)
  }

  /** List the users, one page at a time. */
  async list(
    request: FastifyRequest<{ Querystring: ListUsersDTO }>,
    reply: FastifyReply,
  ) {
    const presenter = this.makePresenter(request, reply)
    const result = await this.listUsersQuery.execute(request.query)

    return presenter.list(result)
  }

  /** Show one user. */
  async show(
    request: FastifyRequest<{ Params: { userId: number } }>,
    reply: FastifyReply,
  ) {
    const presenter = this.makePresenter(request, reply)
    const result = await this.getUserQuery.execute(request.params.userId)

    return presenter.show(result)
  }
}
