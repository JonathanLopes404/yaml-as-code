# YAML as Code

An example of a pattern: **declare what should exist in a small YAML file, and let a tool generate the code from templates.**

You write this:

```yaml
kind: use_case
name: CreateUserUseCase
module: users
description: Creates a user with a hashed password.
input: CreateUserDTO
output:
  success: id
  errors:
    - EmailAlreadyInUse
dependencies:
  - UsersRepository
  - PasswordHasher
```

and `pnpm sync` writes the class, its dependency injection, its test skeleton and everything that depends on it. You (or an AI) only write what is left: the business rule.

> **The generator is not an AI.** It is an ordinary program: the same YAML always produces the same code. An AI, if you use one, comes after, to fill the few places marked `// TODO: business rule`.

The idea comes from Kubernetes manifests: you do not script *how* to get somewhere, you declare *what* should exist, and a tool makes the code match.

## Why

- **Standardized code.** It comes from templates, so every use case, controller and repository looks the same.
- **Fewer tokens.** An AI does not write the boilerplate again and again; it fills the gaps.
- **Easier review.** You review the YAML. The generated part is always the same.
- **Safe to run again.** The tool remembers what it generated, so it updates only what changed and keeps your edits (a three-way merge, like git).
- **Early errors.** The manifests are validated before any code is written: a use case that returns an error nobody declared fails right away.

It works best together with a linter, a formatter, static analysis (SAST) and automated tests. The generator removes the variation; the rest of the chain catches what is left.

## The flow

```text
manifests/*.yaml
      │  validate (references, types)
      ▼
   generator ── templates ──►  src/…  tests/…  migrations/…
      ▲                              │
      │      .generator/state.json   │  you (or an AI) fill the
      └──────── what was generated ◄─┘  `TODO: business rule` spots
```

## The example

A small API with two modules, each with its own routes:

- **users**: `POST /v1/users`, `GET /v1/users` and `GET /v1/users/:userId`.
- **orders**: `POST /v1/orders`, to place an order.

TypeScript, Fastify, zod, neverthrow, tsyringe, and Kysely on Postgres, with a base repository.

| Folder | What is there |
|---|---|
| [`manifests`](manifests) | The YAML, one folder per module. The source of truth. |
| [`generator`](generator) | The small generator: `validate`, `plan` and `sync`, plus its tests. |
| [`src`](src) | The app: generated code and the few hand-written files. |
| [`migrations`](migrations) | Kysely migrations, generated from the models and never edited. |
| [`.generator`](.generator) | The state: what was generated, and a copy of each file for the merge. Commit it. |

## The kinds of manifest

Each kind has its own page: the fields, a real example, the files it generates and how to edit or create one.

| Kind | What it declares | Page |
|---|---|---|
| `model` | A table and its entity, with its relationships (one-to-many and many-to-many) | [model](docs/kinds/model.md) |
| `enum` | A set of values, also a database type | [enum](docs/kinds/enum.md) |
| `custom_field_type` | A field type with rules (size, pattern), written once | [custom-field-type](docs/kinds/custom-field-type.md) |
| `dto` | A data contract and its validation schema | [dto](docs/kinds/dto.md) |
| `error` | A domain error | [error](docs/kinds/error.md) |
| `repository` | Persistence of a model (Kysely) | [repository](docs/kinds/repository.md) |
| `port` | A capability from outside (hashing, e-mail, storage...) | [port](docs/kinds/port.md) |
| `use_case` | A command that changes state | [use-case](docs/kinds/use-case.md) |
| `query` | A read that changes nothing, one item or a page | [query](docs/kinds/query.md) |
| `controller` | HTTP endpoints, with their presenter and routes | [controller](docs/kinds/controller.md) |
| `job` | A background operation (not implemented, an example only) | [job](docs/kinds/job.md) |
| `worker` | The queue consumer that runs a job (not implemented, an example only) | [worker](docs/kinds/worker.md) |

## Guides

1. [Types](docs/types.md): every `type` a field can have, and where.
2. [Getting started](docs/getting-started.md): install, run the tests, start the API.
3. [How it works](docs/how-it-works.md): the state file, `plan` vs `sync`, the merge, the migrations.
4. [Tutorial](docs/tutorial.md): edit a manifest, create new ones, resolve a conflict.

## Working with an AI agent

[`AGENTS.md`](AGENTS.md) tells an agent the workflow: declare the manifest, run `validate`, `plan` and `sync`, fill in only the `TODO: business rule` spots, then prove it with the tests. The skill [`write-manifest`](.claude/skills/write-manifest/SKILL.md) teaches it how to write each manifest, and `.claude/rules/` holds the rules for the manifests, the generated code and the code style, so it never writes by hand a file the generator writes. `CLAUDE.md` only points to `AGENTS.md`.

## Try it in one minute

```bash
pnpm install
pnpm test                # unit tests: generator and app
pnpm test:integration    # the repository and the API, on an in-memory Postgres
pnpm plan                # what sync would apply: nothing, the code is up to date
```

Now edit `manifests/users/models/user.yaml` (add a field) and run `pnpm plan` again.

## What this example does not do

The generator in this repository is **not an official tool**. It is a small CLI written only to show the pattern in practice: readable enough to learn from, not a product to depend on. It generates the first ten kinds above; `job` and `worker` are only described. Real projects add more kinds (value objects, services...) the same way: one manifest schema, one renderer, a few templates.

## License

MIT.
