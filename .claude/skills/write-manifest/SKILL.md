---
name: write-manifest
description: Write or change a YAML manifest in manifests/ and generate its code with pnpm sync, instead of writing the code by hand. Use whenever a task adds or changes a model, enum, DTO, error, repository, port, use case, query or controller, or a route, field, dependency or table.
---

# Write a manifest, then generate

The structure of this app is declared in `manifests/`; the code is generated. Do not write a use case, a repository, a DTO, a controller or a migration by hand: declare it, run the generator, then fill in only what is left.

## 1. Find out what exists

- List the manifests of the module: `ls manifests/<module>/*`. Read the closest one: a new use case is written like `manifests/users/use-cases/create-user.yaml`.
- The types a field can have, and the options of each: `docs/types.md`.
- Read the page of the kind: `docs/kinds/<kind>.md` has every field, a real example, the files it generates and what you write afterwards.
- Before you change or remove something: `pnpm get-references <kind>.<module>.<Name>`.

## 2. Write the manifest

One resource per file, at `manifests/<module>/<kinds>/<kebab-name>.yaml`. Every manifest has `kind`, `name`, `module` and `description` (a sentence in English).

| To get | Kind | Folder |
|---|---|---|
| a table and its entity | `model` | `models/` |
| a set of values (also a database type) | `enum` | `enums/` |
| a field type with rules (size, pattern) | `custom_field_type` | `custom-field-types/` |
| a data contract and its zod schema | `dto` | `dtos/` |
| a domain error | `error` | `errors/` |
| persistence of a model | `repository` | `repositories/` |
| a capability from outside (hashing, e-mail) | `port` | `ports/` |
| a command that changes state | `use_case` | `use-cases/` |
| a read that changes nothing | `query` | `queries/` |
| HTTP endpoints, presenter and routes | `controller` | `controllers/` |

Read `.claude/rules/manifests.md` for the rules (declare before you reference, list every error, `unique`, naming, `extends`).

## 3. Check and generate

```bash
pnpm validate     # the manifests and the references between them
pnpm plan         # what sync would do: create, update, merge, conflict, migrate, skip
pnpm sync         # apply it
```

Read the plan before `sync`. Expect `create` for a new resource and `migrate` for a new or changed model. A `merge` keeps your edits; a `conflict` needs you (fix the markers, run `sync` again). If the plan wants to drop a column or a table, stop and ask before `--allow-destructive`.

## 4. Fill in what cannot be generated

Search for the places left open:

```bash
grep -rn "TODO: business rule\|TODO: read it\|TODO: write the handler" src
```

- Write the body behind each TODO: the types, the dependencies and the declared errors are already there. Return the declared errors; do not throw.
- Replace each `it.todo` of the generated tests with real tests of that body.
- Edit only bodies (`.claude/rules/generated-code.md`). If you need another dependency, error or field, go back to step 2.

## 5. Prove it

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm plan --check
pnpm test:integration     # when you touched a repository, a query or a route
```

`plan --check` exits with 0 when the code matches the manifests. A type error right after a manifest change is expected: it points at the hand-written code that must now handle the new field.
