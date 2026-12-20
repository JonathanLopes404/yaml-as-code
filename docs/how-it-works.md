# How it works

`validate`, `plan` and `sync` share one pipeline. `plan` stops before writing anything; `sync` carries the plan out.

```text
1. load      manifests/**/*.yaml  →  one object per file, checked by a schema for its kind
2. validate  every reference points at a manifest of the right kind
3. render    each resource  →  the files it asks for, from Handlebars templates
4. compare   each file: what is on disk, what was generated last time, what is generated now
5. diff      the models and enums against the snapshot in the state  →  migrations
6. plan      create / update / merge / conflict / delete / migrate / skip
7. sync      write the files, the base copies, the migrations and the state
```

Source: [`generator/src`](../generator/src). Templates: [`generator/templates`](../generator/templates).

## The manifests are the input

Every YAML file has `kind`, `name`, `module` and `description`, plus what its kind needs ([the kinds](../README.md#the-kinds-of-manifest)). A schema per kind ([`schema.ts`](../generator/src/manifests/schema.ts)) rejects unknown fields, so a typo such as `min_lenght` is an error instead of being ignored.

Then the references are checked ([`graph.ts`](../generator/src/manifests/graph.ts)): the DTO a use case takes, the errors it returns, the dependencies it injects, the handler of a controller method. `pnpm validate` stops here:

```text
manifests/users/use-cases/deactivate-user.yaml (DeactivateUserUseCase): error Nope is not declared
```

## Rendering

A *kind* turns a manifest into a list of files: a path, a template and the data for it. For example a `use_case` produces the class and its test. A few files belong to no single manifest and are built from all of them: the Kysely table types (one file per module in `src/infra/kysely/types/`, and the `Database` that joins them) and the container (`src/main/container/index.ts`). Routes need no registry: the server loads `src/infra/fastify/routes/` with `@fastify/autoload`, and the folder `v1/users/` becomes the prefix `/v1/users`.

The templates are plain text with `{{placeholders}}`. All the decisions (names, types, imports, which file) are made in TypeScript before the template runs, so the templates stay readable.

Generated code is written to follow the lint and format rules of the project, so running the formatter on it changes nothing.

## The state

After a sync, [`.generator/state.json`](../.generator/state.json) holds, for each resource, a hash of what it asked for and a hash of each file it generated:

```json
{
  "resources": {
    "use_case/users/CreateUserUseCase": {
      "specHash": "…",
      "files": {
        "src/modules/users/use-cases/create-user.ts": "…",
        "tests/unit/modules/users/use-cases/create-user.test.ts": "…"
      }
    }
  },
  "schemas": ["users"],
  "models": {
    "users/User": { "schema": "users", "table": "users", "columns": { "…": "…" } }
  },
  "enums": { "users/UserRole": ["admin", "member"] },
  "migrations": ["20261220124046_create_schema_users.ts", "…"],
  "conflicts": []
}
```

- `specHash` covers the data a resource gives its templates *and* the text of the templates. Change the YAML or change a template, and the hash changes.
- `.generator/base/<path>` keeps the **text of each generated file as it was written**. It is the common ancestor for the merge below.
- `schemas`, `models`, `enums` and `migrations` are what the next sync compares against to write migrations.

Commit `.generator` with the code. Without it the tool cannot tell what you edited.

## Deciding what to do with each file

For every generated file there are three versions:

| | |
|---|---|
| **disk** | the file as it is now (it may have your edits) |
| **base** | what the generator wrote last time (`.generator/base`) |
| **generated** | what the generator writes now |

| Situation | Action |
|---|---|
| No file on disk | `create` |
| disk = generated | nothing |
| disk = base (you did not touch it) | `overwrite` with generated |
| generated = base (the manifest did not change this file) | nothing: your edits stay |
| all three differ | **merge** (below) |
| a file exists that the tool never wrote | refuse (`--force` takes it over) |

The result for the resource is the worst of its files: `conflict` > `merge` > `create` > `update` > `skip`.

### The merge

When you edited a file *and* its manifest changed, the tool runs a three-way merge, the same one git uses:

```text
git merge-file  <disk>  <base>  <generated>
```

Changes in different places are combined. That is why the body of `CreateUserUseCase.execute` survives a change of the manifest's dependencies: the constructor and the imports change, the body does not.

If both sides changed the same lines, the file gets conflict markers:

```text
<<<<<<< mine
/** My words. */
=======
/** The user to switch off. */
>>>>>>> generated
```

`sync` exits with 1, and refuses to run again until no marker is left in the files recorded in `state.conflicts`.

### Removing a manifest

Delete a manifest and its files are deleted too, **unless you edited them**: those are kept and reported. `--force` deletes them anyway. Migrations are never deleted.

## Import aliases

Each module has an alias: `src/modules/users` is imported as `@users/...`, and the generated code uses it (`import type { EmailAlreadyInUse } from '@users/errors/email-already-in-use'`). Files outside the modules keep `@/` (`@/infra/...`).

`sync` adds the missing aliases to `tsconfig.json` (`paths`) and `vitest.config.ts` (`alias`) when you create a module, and `plan` lists them as `aliases`. It only adds lines: the rest of both files is yours.

## Migrations

Models and enums are compared with their snapshot in the state:

| Change | Result |
|---|---|
| first model or enum of a module | `create_schema_<module>`: each module is a Postgres schema |
| new enum | `create_type_<enum>` |
| value added to an enum | `add_values_<enum>` |
| value removed from an enum | refused: write that migration by hand (Postgres cannot drop enum values) |
| new model | `create_table_<table>` |
| new optional field | `update_table_<table>` adds the column |
| new required field | refused: make it `required: false` or write the migration by hand |
| field removed | needs `--allow-destructive` |
| type or null of a field, or `unique` of a model, changed | refused: write that migration by hand |
| model removed | needs `--allow-destructive` |

A migration is written once, with a timestamp in its name, and never touched again. They are not reformatted by the formatter. Every table gets `id`, `created_at` and `updated_at`. The code uses camelCase (`createdAt`) and the columns are snake_case: the Kysely `CamelCasePlugin` converts between them.

## Where the AI fits

Look for `TODO: business rule` in the generated code: a stub returns `errAsync(new Error('… is not implemented'))` and the test is an `it.todo`. That is all that is left to write: the body of a use case, the query of a repository method, the adapter of a port.

An AI given one of those stubs has a small, well-defined job: the types, the dependencies and the error cases are already there. And because the generator never asks the AI to produce the structure, the structure does not drift.

To keep an agent on this path, the repository carries [`AGENTS.md`](../AGENTS.md) (the workflow and the rules) and the skill [`write-manifest`](../.claude/skills/write-manifest/SKILL.md): write the manifest first, run the commands, and only then write the bodies.

When you change a manifest, the compiler shows what needs a human decision. Add a field and run `pnpm typecheck`: every hand-written place that builds that entity now fails, which is where you decide what the new field means.

## What is hand-written

| File | Why |
|---|---|
| [`src/infra/repositories/kysely/base.ts`](../src/infra/repositories/kysely/base.ts) | The base repository: `findById`, `exists`, `save`, `delete`. Every generated repository extends it. |
| [`src/modules/core/repositories/base.ts`](../src/modules/core/repositories/base.ts) | Its port, `BaseRepository`. |
| [`src/infra/kysely`](../src/infra/kysely) | The database connection and the migration runner. |
| [`src/infra/crypto/scrypt-password-hasher.ts`](../src/infra/crypto/scrypt-password-hasher.ts) | The adapter of the `PasswordHasher` port. |
| [`src/main`](../src/main) | The app and the server (`container/index.ts` is generated). |
| The bodies behind `TODO: business rule` | The use case and the repository methods you declare, such as `linkTags`. |
