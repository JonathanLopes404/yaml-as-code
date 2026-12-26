---
title: TypeScript templates
description: The templates, their default paths and their data.
order: 28
---

# TypeScript templates

How to replace one is in [templates](../templates.md).

| Template | Default path |
|---|---|
| `model/entity.hbs` | `src/modules/<module>/entities/<name>/index.ts` |
| `model/types.hbs` | `src/modules/<module>/entities/<name>/types.ts` |
| `model/test.hbs` | `tests/unit/modules/<module>/entities/<name>/index.test.ts` |
| `enum/enum.hbs` | `src/modules/<module>/enums/<name>.ts` |
| `error/error.hbs` | `src/modules/<module>/errors/<name>.ts` |
| `error/test.hbs` | `tests/unit/modules/<module>/errors/<name>.test.ts` |
| `dto/dto.hbs` | `src/modules/<module>/dtos/<name>.ts` |
| `dto/schema.hbs` | `src/infra/zod/schemas/<module>/<name>.ts` |
| `repository/port.hbs` | `src/modules/<module>/repositories/<name>/index.ts` |
| `repository/implementation.hbs` | `src/infra/repositories/kysely/<module>/<name>.ts` |
| `repository/mapper.hbs` | `src/infra/repositories/kysely/<module>/<name>.mapper.ts` |
| `query/port.hbs` | `src/modules/<module>/queries/<name>/index.ts` |
| `query/implementation.hbs` | `src/infra/queries/kysely/<module>/<name>.ts` |
| `shared/errors.hbs` | `src/infra/kysely/helpers/errors.ts` |
| `shared/pagination.hbs` | `src/modules/core/types/pagination.ts` |
| `database/types/module.hbs` | `src/infra/kysely/types/<module>.ts` |
| `database/types/index.hbs` | `src/infra/kysely/types/index.ts` |
| `database/migration.hbs` | `migrations/<timestamp>_<name>.ts` |

The `database/` templates, `repository/implementation`, `repository/mapper`,
`query/implementation` and `shared/errors` only run with a
[database](database.md). The `shared/` ones are written once, when something
uses them.

The path of `database/types/module.hbs` gets `name`, `module` and `modulePath`;
of `database/migration.hbs`, `name` and `timestamp`; of
`database/types/index.hbs`, nothing.

## Data

| Template | Also gets |
|---|---|
| `enum/enum.hbs` | `values[]`: `name`, `value`, `literal` (quoted), `description` |
| `model/entity.hbs` | `imports[]`, `typesFrom`, `key`, `fields[]`, `ownFields[]`, `base`, `extended`, `defaults[]`, `omitted`, `stateType` |
| `model/types.hbs` | `imports[]`, `key`, `fields[]`, `ownFields[]`, `base`, `defaults[]`, `omitted`, `stateType` |
| `model/test.hbs` | `imports[]`, `key`, `base`, `fields[]` without the key and the defaults, `defaults[]` |
| `error/error.hbs` | `imports[]`, `fields[]`, `message`, `wraps` (`super` does not fit in a line) |
| `error/test.hbs` | `imports[]`, `fields[]`, `message` |
| `dto/dto.hbs` | `imports[]`, `schema` |
| `dto/schema.hbs` | `imports[]`, `schema`, `fields[]`: `name`, `description`, `expression` |
| `repository/port.hbs` | `imports[]`, `methods[]`: `name`, `description`, `signature`, `parameters[]`, `returns` |
| `repository/implementation.hbs` | `imports[]`, `className`, `port`, `entity`, `variable`, `key`, `table`, `extended`, `signatures` (of the methods of every repository), `methods[]`, `uniqueErrors[]`, `usesEntity`, `saveErrorSignature`, `toEntity`, `toRow`, `database`, `toError`, `violatedConstraint` |
| `repository/mapper.hbs` | `imports[]`, `entity`, `variable`, `toEntity`, `toRow`, `database`, `table`, `fields[]`: `name`, `column`, `cast` |
| `query/port.hbs` | `imports[]`, `signature`, `parameters[]`, `returns` |
| `query/implementation.hbs` | `imports[]`, `className`, `port`, `database`, `signature`, `message` |

- `imports[]`: `from`, `names[]`, `typeOnly`.
- `fields[]`: `name`, `description`, `type`, `nullable`, `primaryKey`, `sample`
  (a value for tests, as source code). Relationships come after the fields.
- `ownFields[]`: `fields[]` without what comes from `extends`.
- `base`: absent without `extends`. `name` is the class of the base, and in
  `types.hbs` `props` is its interface. With a `base`, `imports[]` has only the
  types of `ownFields[]` and of the defaults.
- `extended`: another model extends this one.
- `key`: the field that is the primary key.
- `defaults[]`: the fields with a `default`, each with `default.expression` and
  `default.assertion`.
- `omitted`: what `create` does not ask for, as `'id' | 'status'`.
- `stateType`: the type of what the entity holds.

## Database data

They get the shape of the database, not Kysely code, so you can write them for
another library.

| Template | Gets |
|---|---|
| `database/types/module.hbs` | `module`, `databaseName`, `usesGenerated`, `imports[]`, `tables[]` |
| `database/types/index.hbs` | `imports[]`, `databases[]` |
| `database/migration.hbs` | `name`, `usesSql`, `up` and `down`; once for each file |

- `tables[]`: `schema`, `name`, `key`, `typeName`, `base` and `columns[]`
  (`name`, `type`, `nullable`, `generated`). With `extends`, `base.name` is the
  type of the inherited table and `columns[]` has only what this one adds.
- `up` and `down`: `steps[]` and `usesDatabase`.

Each step has `operation`, a flag of the same name for `{{#if}}`, `schema` and:

| Operation | Also has |
|---|---|
| `createSchema`, `dropSchema` | |
| `createEnum`, `dropEnum` | `name`, `values[]` |
| `addEnumValue` | `name`, `value` |
| `createTable` | `table`, `columns[]`, `compositeKey[]`, `inherits` (`schema`, `table`) |
| `dropTable` | `table` |
| `addColumn` | `table`, `column` |
| `dropColumn` | `table`, `name` |
| `setDefault` | `table`, `column`, `default` (absent: removed) |
| `addForeignKey` | `table`, `name`, `column`, `targetSchema`, `targetTable`, `targetColumn`, `cascade` |
| `addUnique` | `table`, `name`, `columns[]` |
| `dropConstraint` | `table`, `name` |
| `irreversible` | `reason`, and no `schema` |

A column has `name`, `sqlType`, `enumType` (`schema`, `name`), `nullable`,
`notNull`, `primaryKey`, `modified` (it has any of the three) and `default`
(`kind`, `value`, `isNow`, `isUuid`).
