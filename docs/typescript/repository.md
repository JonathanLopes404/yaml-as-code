---
title: repository in TypeScript
description: The interface and the Kysely implementation of a repository.
order: 25
---

# `repository` in TypeScript

What the manifest means is in [`repository`](../spec/repository.md). It
generates an interface and, with a [database](database.md), a
[Kysely](https://kysely.dev) implementation. Every method returns a
[neverthrow](https://github.com/supermacro/neverthrow) result instead of
throwing. The project needs `neverthrow` installed.

| Method | Returns |
|---|---|
| `findById(id)` | `ResultAsync<User \| null, Error>` |
| `exists(id)` | `ResultAsync<boolean, Error>` |
| `findAll()` | `ResultAsync<User[], Error>` |
| `stream()` | `AsyncIterable<Result<User, Error>>` |
| `save(user)` | `ResultAsync<User, Error>`, and the errors of `unique` |
| `delete(id)` | `ResultAsync<void, Error>` |

## Stream

```ts
for await (const result of users.stream()) {
  if (result.isErr()) {
    break
  }
}
```

It reads with a cursor. The `PostgresDialect` of Kysely only has one with its
`cursor` option, such as [`pg-cursor`](https://www.npmjs.com/package/pg-cursor).

## Transactions

The constructor takes a `Kysely<Database>`, so a transaction works too:

```ts
await database.transaction().execute(async (transaction) => {
  const users = new KyselyUsersRepository(transaction)
})
```

A result does not throw: to roll back, throw when it `isErr()`.
