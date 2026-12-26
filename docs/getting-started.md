---
title: Getting started
description: Set up a project and generate the first entity.
order: 2
---

# Getting started

You need Node 24 or newer and `git` (used to merge your edits).

## Set up

In the folder of your project:

```bash
yac init
```

It creates `yac.yaml` (with `database: postgres`; remove the line if you do not
want the [database layer](database.md)), the `manifests/` folder and the
[instructions for AI agents](commands.md#init). It never overwrites a file.

## Write a manifest

`manifests/users/models/user.yaml`:

```yaml
kind: model
name: User
module: users
description: A person who can sign in.
fields:
  - name: id
    description: Identifier.
    type: uuid
    primary_key: true
  - name: name
    description: Full name.
    type: string
```

One manifest per file, ending in `.yaml` or `.yml`. The folders under
`manifests/` are a convention: what counts is the `kind` and the `module`
written in the file.

## Generate

```bash
yac check   # are the manifests right?
yac plan    # what would change?
yac sync    # change it
```

This writes:

```text
src/modules/users/entities/user/index.ts
src/modules/users/entities/user/types.ts
tests/unit/modules/users/entities/user/index.test.ts
src/infra/kysely/types/users.ts
src/infra/kysely/types/index.ts
migrations/<timestamp>_create_schema_users.ts
migrations/<timestamp>_create_table_users_users.ts
```

The generated test uses [Vitest](https://vitest.dev): install it in your
project to run the tests.

Commit the `.yac/` folder with your code. See [how it works](how-it-works.md).
