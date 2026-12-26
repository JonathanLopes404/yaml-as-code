---
title: query in TypeScript
description: The interface and the class generated for a query.
order: 26
---

# `query` in TypeScript

What the manifest means is in [`query`](../spec/query.md). It generates an
interface and, with a [database](database.md), a class that takes a
`Kysely<Database>`, where you write the query.

```ts
export interface ListUsersQuery {
  execute(
    input: ListUsersDTO,
  ): ResultAsync<PaginatedData<UserSummaryDTO>, Error>
}
```

The result is a [neverthrow](https://github.com/supermacro/neverthrow) one. A
paginated query gives:

```ts
interface PaginatedData<T> {
  data: T[]
  pagination: {
    currentPage: number
    pageSize: number
    hasNextPage: boolean
  }
}
```
