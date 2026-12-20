# `query`

A read: it answers a question and changes nothing. Where a [use case](use-case.md) is a command that goes through the domain, a query goes straight to the database and returns the shape the client needs, never the entity.

## Example

[`manifests/users/queries/list-users.yaml`](../../manifests/users/queries/list-users.yaml)

```yaml
kind: query
name: ListUsersQuery
module: users
description: Lists the users, one page at a time.
input: ListUsersDTO
output:
  success: UserSummaryDTO
  paginated: true
```

[`manifests/users/queries/get-user.yaml`](../../manifests/users/queries/get-user.yaml)

```yaml
kind: query
name: GetUserQuery
module: users
description: Shows one user.
input:
  type: id
output:
  success: UserSummaryDTO
  errors:
    - UserNotFound
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` is PascalCase and ends in `Query`. |
| `input` | no | A [dto](dto.md), or `{ type: id }` for a built-in or custom field type. None for a query that takes nothing. |
| `output.success` | yes | A [dto](dto.md) or a [model](model.md): what one item looks like. |
| `output.paginated` | no | `true`: the answer is `PaginatedData<success>` (`data` and `pagination`: `currentPage`, `pageSize`, `hasNextPage`). |
| `output.errors` | no | The [errors](error.md) it can return. |

## What it generates

| File | What |
|---|---|
| `src/modules/users/queries/list-users/index.ts` | The port: a `Symbol` token and the interface with `execute`. |
| `src/infra/queries/kysely/users/list-users.ts` | `KyselyListUsersQuery`, with the signature and a stub body. |
| `src/main/container/index.ts` | Registers the token with the class (rebuilt from all the queries). |

```ts
export interface ListUsersQuery {
  execute(
    input: ListUsersDTO,
  ): ResultAsync<PaginatedData<UserSummaryDTO>, Error>
}
```

The body of `execute` is yours. The one in the example builds the query with Kysely, never selects `passwordHash`, and hands it to `withPagination` ([`queries.ts`](../../src/infra/kysely/helpers/queries.ts)), which reads one row more than the page to know whether there is a next page:

```ts
return withPagination(
  this.database
    .selectFrom('users.users')
    .select(['id', 'name', 'email', 'role'])
    .orderBy('id'),
  input,
)
```

`PaginatedData` and `PaginationParams` ([`pagination.ts`](../../src/modules/core/types/pagination.ts)) are hand-written. The presenter answers a paginated query with `okWithPagination`: `{ ok, data, pagination }`.

## Edit it

Change the output or the input and run `pnpm sync`: the port and the class signature change, and `pnpm typecheck` shows the body that must follow. Your body is kept by the merge.

## Create one

1. Create the [DTO](dto.md) of the answer (and of the input, if it has one).
2. Create `manifests/<module>/queries/<name>.yaml`.
3. Give it to a [controller](controller.md) method as its `handler`, and write the body.

The integration tests of these two queries are in [`users.routes.test.ts`](../../tests/integration/infra/fastify/routes/v1/users/users.routes.test.ts): they call the route and read PGlite.
