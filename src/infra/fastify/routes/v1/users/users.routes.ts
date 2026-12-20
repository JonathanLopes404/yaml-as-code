import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod'
import { container } from 'tsyringe'
import { z } from 'zod'
import { UsersController } from '@/infra/fastify/controllers/users/users'
import { createUserSchema } from '@/infra/zod/schemas/users/create-user'
import { listUsersSchema } from '@/infra/zod/schemas/users/list-users'

const usersRoutes: FastifyPluginAsyncZod = async (app) => {
  const controller = container.resolve(UsersController)

  app.post(
    '/',
    { schema: { body: createUserSchema } },
    controller.create.bind(controller),
  )

  app.get(
    '/',
    { schema: { querystring: listUsersSchema } },
    controller.list.bind(controller),
  )

  app.get(
    '/:userId',
    {
      schema: { params: z.object({ userId: z.coerce.number().int().min(1) }) },
    },
    controller.show.bind(controller),
  )
}

export default usersRoutes
