---
title: Templates
description: Change what is generated and where.
order: 4
---

# Templates

Each file is written by a [Handlebars](https://handlebarsjs.com) template:

| Template | Default path |
|---|---|
| `model/entity.hbs` | `src/modules/<module>/entities/<name>/index.ts` |
| `model/types.hbs` | `src/modules/<module>/entities/<name>/types.ts` |
| `model/test.hbs` | `tests/unit/modules/<module>/entities/<name>/index.test.ts` |
| `enum/enum.hbs` | `src/modules/<module>/enums/<name>.ts` |
| `error/error.hbs` | `src/modules/<module>/errors/<name>.ts` |
| `error/test.hbs` | `tests/unit/modules/<module>/errors/<name>.test.ts` |
| `database/types/module.hbs` | `src/infra/kysely/types/<module>.ts` |
| `database/types/index.hbs` | `src/infra/kysely/types/index.ts` |
| `database/migration.hbs` | `migrations/<timestamp>_<name>.ts` |

The last three only run with a [database](database.md).

A file with the same name in `.yac/templates/` replaces the default.
`yac init --templates` copies the defaults there. A copied template no longer
receives the improvements of new versions.

## Where a file goes

The front-matter of a template says where its file is written:

```handlebars
---
path: src/domain/{{modulePath}}/{{kebab name}}.ts
---
```

- **Only the front-matter** moves the file and keeps the default content, so you
  still receive improvements to it.
- **Only the content** keeps the default path.
- A `path` that starts with `{{` must be quoted.

The path gets `kind`, `name`, `module` (`fiscal.nfe`) and `modulePath`
(`fiscal/nfe`). `database/types/module.hbs` gets `name`, `module` and `modulePath`;
`database/migration.hbs` gets `name` and `timestamp`; `database/types/index.hbs` gets
nothing. Generated files import each other by relative paths, so they
follow any change of `path`.

A path must stay inside the project, outside `.git` and `.yac`, and no two files
can share one.

## Helpers

| Helper | `UserRole` becomes |
|---|---|
| `{{kebab name}}` | `user-role` |
| `{{snake name}}` | `user_role` |
| `{{camel name}}` | `userRole` |
| `{{pascal name}}` | `UserRole` |
| `{{importLine this}}` | an `import` statement, from an item of `imports` |
| `{{quote value}}` | a value as TypeScript source, such as `'open'` |

## Data

The templates of a manifest get `name`, `module`, `modulePath` and
`description`.

| Template | Also gets |
|---|---|
| `enum/enum.hbs` | `values[]`: `name`, `value`, `literal` (quoted), `description` |
| `model/entity.hbs` | `imports[]`, `typesFrom`, `key`, `fields[]`, `ownFields[]`, `base`, `extended`, `defaults[]`, `omitted`, `stateType` |
| `model/types.hbs` | `imports[]`, `key`, `fields[]`, `ownFields[]`, `base`, `defaults[]`, `omitted`, `stateType` |
| `model/test.hbs` | `imports[]`, `key`, `base`, `fields[]` without the key and the defaults, `defaults[]` |
| `error/error.hbs` | `imports[]`, `fields[]`, `message`, `wraps` (`super` does not fit in a line) |
| `error/test.hbs` | `imports[]`, `fields[]`, `message` |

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
