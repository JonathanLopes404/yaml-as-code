import { toError } from '@core/helpers/errors'
import type { UserSummaryDTO } from '@users/dtos/user-summary'
import { UserNotFound } from '@users/errors/user-not-found'
import type { GetUserQuery } from '@users/queries/get-user'
import type { Kysely } from 'kysely'
import { errAsync, okAsync, ResultAsync } from 'neverthrow'
import { inject, injectable } from 'tsyringe'
import { DatabaseToken } from '@/infra/kysely/database'
import type { Database } from '@/infra/kysely/types'

/** Shows one user. */
@injectable()
export class KyselyGetUserQuery implements GetUserQuery {
  constructor(
    @inject(DatabaseToken) private readonly database: Kysely<Database>,
  ) {}

  execute(input: number): ResultAsync<UserSummaryDTO, UserNotFound | Error> {
    const read = this.database
      .selectFrom('users.users')
      .select(['id', 'name', 'email', 'role'])
      .where('id', '=', input)
      .executeTakeFirst()

    return ResultAsync.fromPromise(read, toError).andThen((row) =>
      row ? okAsync(row) : errAsync(new UserNotFound()),
    )
  }
}
