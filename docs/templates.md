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
(`fiscal/nfe`). Generated files import each other by relative paths, so they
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

## Data

Every template gets `name`, `module`, `modulePath` and `description`.

| Template | Also gets |
|---|---|
| `enum/enum.hbs` | `values[]`: `name`, `value`, `literal` (quoted), `description` |
| `model/entity.hbs` | `imports[]`, `typesFrom`, `key`, `fields[]` |
| `model/types.hbs` | `imports[]`, `key`, `fields[]` |
| `model/test.hbs` | `imports[]`, `key`, `fields[]` (without the key) |

- `imports[]`: `from`, `names[]`, `typeOnly`.
- `fields[]`: `name`, `description`, `type`, `nullable`, `primaryKey`, `sample`
  (a value for tests, as source code). Relationships come after the fields.
- `key`: the field that is the primary key.
