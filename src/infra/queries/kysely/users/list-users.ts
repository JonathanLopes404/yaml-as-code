import type { PaginatedData } from '@core/types/pagination'
import type { ListUsersDTO } from '@users/dtos/list-users'
import type { UserSummaryDTO } from '@users/dtos/user-summary'
import type { ListUsersQuery } from '@users/queries/list-users'
import type { Kysely } from 'kysely'
import type { ResultAsync } from 'neverthrow'
import { inject, injectable } from 'tsyringe'
import { DatabaseToken } from '@/infra/kysely/database'
import { withPagination } from '@/infra/kysely/helpers/queries'
import type { Database } from '@/infra/kysely/types'

/** Lists the users, one page at a time. */
@injectable()
export class KyselyListUsersQuery implements ListUsersQuery {
  constructor(
    @inject(DatabaseToken) private readonly database: Kysely<Database>,
  ) {}

  execute(
    input: ListUsersDTO,
  ): ResultAsync<PaginatedData<UserSummaryDTO>, Error> {
    return withPagination(
      this.database
        .selectFrom('users.users')
        .select(['id', 'name', 'email', 'role'])
        .orderBy('id'),
      input,
    )
  }
}
