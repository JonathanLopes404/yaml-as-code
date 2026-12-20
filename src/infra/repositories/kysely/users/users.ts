import type { User } from '@users/entities/user'
import { EmailAlreadyInUse } from '@users/errors/email-already-in-use'
import type { UsersRepository } from '@users/repositories/users'
import type { Kysely } from 'kysely'
import { inject, injectable } from 'tsyringe'
import { DatabaseToken } from '@/infra/kysely/database'
import type { Database } from '@/infra/kysely/types'
import { KyselyBaseRepository } from '@/infra/repositories/kysely/base'
import { UsersMapper } from '@/infra/repositories/kysely/users/users.mapper'

/** Persistence of users. */
@injectable()
export class KyselyUsersRepository
  extends KyselyBaseRepository<User, 'users.users', EmailAlreadyInUse>
  implements UsersRepository
{
  protected readonly entityName = 'User'
  protected readonly tableName = 'users.users'
  protected readonly mapper = new UsersMapper()
  protected readonly uniqueErrors = {
    users_email_key: () => new EmailAlreadyInUse(),
  }

  constructor(@inject(DatabaseToken) database: Kysely<Database>) {
    super(database)
  }
}
