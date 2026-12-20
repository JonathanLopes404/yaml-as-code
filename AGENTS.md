# Agent instructions

Most of this code is **generated from YAML manifests** in `manifests/`. The manifests are the source of truth. Do not write by hand a file the generator writes.

## The workflow

1. **Declare**: write or edit the manifest in `manifests/<module>/<kind>/<name>.yaml`. The [write-manifest skill](.claude/skills/write-manifest/SKILL.md) says how, and `docs/kinds/<kind>.md` lists the fields of each kind.
2. **Check**: `pnpm validate`, then `pnpm plan` to see what `sync` would do.
3. **Generate**: `pnpm sync`.
4. **Fill in the rest**: write only what the generator cannot, the places marked `// TODO: business rule` (a use case, a repository method, a query, a controller handler marked `custom`) and the `it.todo` tests next to them.
5. **Prove it**: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration`. Then `pnpm plan --check` must exit with 0.

## Rules

The rules are in `.claude/rules/`, each loaded for the files it covers:

| File | Covers | What |
|---|---|---|
| [`manifests.md`](.claude/rules/manifests.md) | `manifests/**/*.yaml` | How to write a manifest. |
| [`generated-code.md`](.claude/rules/generated-code.md) | `src`, `tests`, `migrations` | What you may edit by hand, conflicts, destructive migrations. |
| [`code-style.md`](.claude/rules/code-style.md) | `src`, `tests`, `generator` | Naming, files, errors, imports. |

The one rule to keep in mind: a change of structure goes in the manifest, never straight into a generated file.

## Where things are

| Path | What |
|---|---|
| `manifests/` | The YAML. Edit it. |
| `src/`, `tests/` | Generated code and the few hand-written files (`docs/how-it-works.md`, "What is hand-written"). |
| `migrations/` | Kysely migrations, generated from the models. |
| `.generator/` | The state of the generator. Commit it. |
| `generator/` | The generator itself, with its templates and tests. Change it only when the task is about the generator. |
| `docs/` | One page per kind, how it works, a tutorial. |
