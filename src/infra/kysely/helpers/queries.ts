import { toError } from '@core/helpers/errors'
import type { PaginatedData, PaginationParams } from '@core/types/pagination'
import type { SelectQueryBuilder } from 'kysely'
import { ResultAsync } from 'neverthrow'

/**
 * Reads one page. It asks for one row more than the page holds: that row only
 * tells whether there is a next page, and is not returned.
 */
export function withPagination<DB, TB extends keyof DB & string, O>(
  query: SelectQueryBuilder<DB, TB, O>,
  { page, pageSize }: PaginationParams,
): ResultAsync<PaginatedData<O>, Error> {
  return ResultAsync.fromPromise(
    query
      .limit(pageSize + 1)
      .offset((page - 1) * pageSize)
      .execute(),
    toError,
  ).map((rows) => ({
    data: rows.slice(0, pageSize),
    pagination: {
      currentPage: page,
      pageSize,
      hasNextPage: rows.length > pageSize,
    },
  }))
}
