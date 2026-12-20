import { GetUserQueryToken } from '@users/queries/get-user'
import { ListUsersQueryToken } from '@users/queries/list-users'
import { container } from 'tsyringe'
import { KyselyGetUserQuery } from '@/infra/queries/kysely/users/get-user'
import { KyselyListUsersQuery } from '@/infra/queries/kysely/users/list-users'

container.register(GetUserQueryToken, { useClass: KyselyGetUserQuery })
container.register(ListUsersQueryToken, { useClass: KyselyListUsersQuery })
