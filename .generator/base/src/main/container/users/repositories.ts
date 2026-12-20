import { UsersRepositoryToken } from '@users/repositories/users'
import { container } from 'tsyringe'
import { KyselyUsersRepository } from '@/infra/repositories/kysely/users/users'

container.register(UsersRepositoryToken, { useClass: KyselyUsersRepository })
