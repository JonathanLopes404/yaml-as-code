---
title: Database in TypeScript
description: Kysely types and how to run the migrations.
order: 27
---

# Database in TypeScript

With a [database](../database.md), `sync` writes the
[Kysely](https://kysely.dev) types of each module and the migrations. To use
another library, replace the `database/` [templates](templates.md).

Your Kysely instance needs the `CamelCasePlugin`:

```ts
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely'
import type { Database } from './infra/kysely/types'

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({ pool }),
  plugins: [new CamelCasePlugin()],
})
```

## Running migrations

yac writes them; your project runs them, with the Kysely `Migrator`:

```ts
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { FileMigrationProvider, Migrator } from 'kysely/migration'

const migrator = new Migrator({
  db,
  provider: new FileMigrationProvider({
    fs,
    path,
    migrationFolder: path.resolve('migrations'),
  }),
})

const { error } = await migrator.migrateToLatest()
```

The `Migrator` runs all pending migrations in one transaction.

## Inheritance

The types follow [`extends`](../spec/model.md#extends):
`interface AdminsTable extends UsersTable`.
