---
title: Commands
description: init, check, plan, sync and get-references.
order: 3
---

# Commands

Every command takes `--root <directory>` (default: the current folder).

| Command | What it does | Exits with 1 when |
|---|---|---|
| `yac init` | Creates `yac.yaml`, `manifests/` and the [instructions for AI agents](#init). Never overwrites. | It cannot write |
| `yac check` | Checks the manifests and templates. Writes nothing. | There is any error |
| `yac plan` | Shows what `sync` would do. Writes nothing. | There is an error |
| `yac sync` | Applies the plan. | There is an error, a merge conflict or a change it cannot migrate |
| `yac get-references <resource>` | Lists what uses a resource. | The resource does not exist |

## Options

| Option | Command | Effect |
|---|---|---|
| `--language <name>` | `init` | The language to generate. Only `typescript` (or `ts`), the default. |
| `--database <name>` | `init` | `postgres`, the default, or `none`. |
| `--no-install` | `init`, `sync` | Does not run the package manager; shows the commands. |
| `--templates` | `init` | Copies the default templates to `.yac/templates/`. |
| `--check` | `plan` | Exits with 1 when something would change. Use it in CI. |
| `--allow-destructive` | `plan`, `sync` | Writes migrations that drop [database](database.md) data. |
| `--no-migration` | `sync` | Records the new shape of the database without a migration. |
| `--force` | `plan`, `sync` | Overwrites files yac does not manage, and deletes edited files whose manifest is gone. |

## Dependencies

`init` and `sync` install, with the package manager of the project, what the
[language](index.md#languages) and the database need and the project does not
have yet. `plan` shows it. `plan --check` does not count it.

A dependency is removed only when yac installed it, it is not needed any more
**and** no file of the project imports it. Otherwise it stays, and the files that
import it are listed. What yac installed is written in `.yac/state.json`.

## init

For AI agents, it writes:

| File | What |
|---|---|
| `.claude/skills/yac/` | A skill with the workflow and this documentation |
| `.claude/rules/manifests.md` | How to write a manifest |
| `.claude/rules/generated-code.md` | What may be edited by hand |
| `AGENTS.md` | That a change of structure goes in the manifest |
| `CLAUDE.md` | Imports `AGENTS.md` |

An `AGENTS.md` or `CLAUDE.md` you already have keeps its content: the lines are
added at the end, once.

## check

Reports all the problems it finds, each with its file and line:

```text
manifests/users/models/user.yaml:15: `Nope` not found: looked for custom_field_type or enum `Nope` in module `users`
```

## get-references

Takes the [full form](spec/references.md) of a reference:

```bash
yac get-references enum.users.UserRole
# model.users.User
```
