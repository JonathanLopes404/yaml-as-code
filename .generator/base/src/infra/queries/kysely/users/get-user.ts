import type { UserSummaryDTO } from '@users/dtos/user-summary'
import type { UserNotFound } from '@users/errors/user-not-found'
import type { GetUserQuery } from '@users/queries/get-user'
import type { Kysely } from 'kysely'
import type { ResultAsync } from 'neverthrow'
import { errAsync } from 'neverthrow'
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
    // TODO: read it with this.database
    return errAsync(new Error('GetUserQuery is not implemented'))
  }
}
