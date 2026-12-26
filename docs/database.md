---
title: Database
description: Tables, types and migrations for Postgres with Kysely.
order: 7
---

# Database

With this line in `yac.yaml`, models and enums also reach the database:

```yaml
database: postgres
```

`sync` then writes the [Kysely](https://kysely.dev) types of each module and,
when the shape of the database changed, migrations. To use another library,
replace the `database/` [templates](templates.md).

## Names and types

| Manifest | Database |
|---|---|
| Module `fiscal.nfe` | Schema `fiscal_nfe` |
| Model `User` | Table `users`, or its `table` |
| Field `birthDate` | Column `birth_date` |
| `belongs_to` named `company` | Column `company_id` with a foreign key |
| `has: [Tag]` in `Order` named `tags` | Table `order_tags`, rows deleted with either side |
| `enum` | A Postgres enum type |

| Field type | Column |
|---|---|
| `integer` | `integer`; `serial` in a primary key |
| `uuid` | `uuid`; `gen_random_uuid()` in a primary key |
| `string` | `varchar(length ?? max_length ?? 255)` |
| `boolean` | `boolean` |
| `date` | `date` |
| `datetime` | `timestamptz` |

Your Kysely instance needs the `CamelCasePlugin`:

```ts
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely'
import type { Database } from './infra/kysely/types'

export const db = new Kysely<Database>({
  dialect: new PostgresDialect({ pool }),
  plugins: [new CamelCasePlugin()],
})
```

## Migrations

One file for each thing that changes, named after it:

| File | Content |
|---|---|
| `create_schema_<schema>` | the schema |
| `create_type_<schema>_<enum>` | the enum |
| `add_values_<schema>_<enum>` | new values of an enum |
| `create_table_<schema>_<table>` | the table, its foreign keys and `unique` |
| `update_table_<schema>_<table>` | what changes in a table |
| `add_foreign_keys_…`, `drop_foreign_keys_…` | the keys that close a cycle between tables |
| `drop_table_…`, `drop_type_…` | removals |

Each name starts with a timestamp, in the order the files have to run: what a
table depends on comes first.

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

A migration is written once and never changed. Edit it freely before you run it.
If one of the files of a `sync` cannot be written, none is kept.

## What a change produces

yac compares the manifests with the shape recorded in `.yac/state.json`.

| Change | Result |
|---|---|
| New table, or new column that is optional or has a `default` | migration |
| New required column without a `default` | refused |
| New `unique`, enum value or `default` | migration |
| Removed table, column or enum | needs `--allow-destructive` |
| Changed type, nullability, table name or parent; removed enum value | refused |

A renamed field is a removed column and a new one.

When a change is refused, write the migration yourself and run
`yac sync --no-migration`. It records **the whole new shape**, so your file has
to cover every change shown by `yac plan`.

Postgres cannot use an enum value in the transaction that adds it: add the value
in one `sync`, and use it as a `default` in the next. Run the migrations of the
first before the second `sync`, because the Kysely `Migrator` runs pending
migrations in one transaction.

## Inheritance

A model with [`extends`](spec/model.md#extends) is a table that
[inherits](https://www.postgresql.org/docs/current/ddl-inherit.html) the table
of its base: a query on `users` also returns the rows of `admins`, and both
share the sequence of the key. The Kysely types follow it:
`interface AdminsTable extends UsersTable`.

Postgres inheritance has limits you need to know:

- A foreign key to `users` **rejects** the id of a row in `admins`. An `Order`
  that `belongs_to` `User` cannot point at an admin.
- A primary key or `unique` of `users` does not cover `admins`: the same e-mail
  can be in both.
