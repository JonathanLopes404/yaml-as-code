import { container } from 'tsyringe'
import { UsersPresenter } from '@/infra/fastify/presenters/users/users'
import type { PresenterFactory } from '@/infra/fastify/types'

container.register<PresenterFactory<UsersPresenter>>('UsersPresenter', {
  useValue: (request, reply) => new UsersPresenter(request, reply),
})
