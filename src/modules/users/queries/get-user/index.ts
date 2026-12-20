import type { UserSummaryDTO } from '@users/dtos/user-summary'
import type { UserNotFound } from '@users/errors/user-not-found'
import type { ResultAsync } from 'neverthrow'

export const GetUserQueryToken = Symbol('GetUserQuery')

/** Shows one user. */
export interface GetUserQuery {
  execute(input: number): ResultAsync<UserSummaryDTO, UserNotFound | Error>
}
