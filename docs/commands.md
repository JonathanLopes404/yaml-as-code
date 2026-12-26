---
title: Commands
description: init, check, plan, sync and get-references.
order: 3
---

# Commands

Every command takes `--root <directory>` (default: the current folder).

| Command | What it does | Exits with 1 when |
|---|---|---|
| `yac init` | Creates `yac.yaml`, `manifests/` and the agent skill. Never overwrites. | It cannot write |
| `yac check` | Checks the manifests and templates. Writes nothing. | There is any error |
| `yac plan` | Shows what `sync` would do. Writes nothing. | There is an error |
| `yac sync` | Applies the plan. | There is an error or a merge conflict |
| `yac get-references <resource>` | Lists what uses a resource. | The resource does not exist |

## Options

| Option | Command | Effect |
|---|---|---|
| `--language <name>` | `init` | The language to generate. Only `typescript`, the default. |
| `--templates` | `init` | Copies the default templates to `.yac/templates/`. |
| `--check` | `plan` | Exits with 1 when something would change. Use it in CI. |
| `--force` | `plan`, `sync` | Overwrites files yac does not manage, and deletes edited files whose manifest is gone. |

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
