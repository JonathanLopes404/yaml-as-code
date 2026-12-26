---
title: Templates
description: Change what is generated and where.
order: 4
---

# Templates

Each file is written by a [Handlebars](https://handlebarsjs.com) template. Each
language has its own, listed with their paths and data in the pages of the
[language](index.md#languages).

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
| `{{trim name "Role"}}` | `User` |
| `{{importLine this}}` | an `import` statement, from an item of `imports` |
| `{{quote value}}` | a value as source code, such as `'open'` |

## Data

The templates of a manifest get `name`, `module`, `modulePath` and
`description`, and what each language adds.
