---
title: Getting started with TypeScript
description: Set up a project and generate the first entity.
order: 21
---

# Getting started with TypeScript

You need Node 24 or newer and `git` (used to merge your edits).

## Set up

In the folder of your project:

```bash
yac init --language ts --database postgres
```

Those are the defaults; `--database none` leaves out the
[database layer](../database.md).

It creates `yac.yaml`, the `manifests/` folder and the
[instructions for AI agents](../commands.md#init), and never overwrites a file of
yours. It also [installs](../commands.md#dependencies) what the generated code
uses, listed in [TypeScript](index.md), with npm, pnpm, yarn or bun: the one your
project already uses.

## Write a manifest

First the [module](../spec/module.md), in `manifests/users/index.yaml`:

```yaml
kind: module
name: users
description: Who signs in.
```

Then an entity of it, in `manifests/users/models/user.yaml`:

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

For the `User` above, `sync` writes:

```text
src/modules/users/entities/user/index.ts
src/modules/users/entities/user/types.ts
tests/unit/modules/users/entities/user/index.test.ts
src/infra/kysely/types/users.ts
src/infra/kysely/types/index.ts
migrations/<timestamp>_create_schema_users.ts
migrations/<timestamp>_create_table_users_users.ts
```

Every path can be changed in the [templates](templates.md). To run the
migrations, see [database in TypeScript](database.md#running-migrations).

Commit the `.yac/` folder with your code. See
[how it works](../how-it-works.md).
