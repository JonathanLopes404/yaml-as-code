import type { PaginatedData } from '@core/types/pagination'
import type { ListUsersDTO } from '@users/dtos/list-users'
import type { UserSummaryDTO } from '@users/dtos/user-summary'
import type { ResultAsync } from 'neverthrow'

export const ListUsersQueryToken = Symbol('ListUsersQuery')

/** Lists the users, one page at a time. */
export interface ListUsersQuery {
  execute(
    input: ListUsersDTO,
  ): ResultAsync<PaginatedData<UserSummaryDTO>, Error>
}
