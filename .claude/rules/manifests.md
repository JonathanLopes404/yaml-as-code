---
trigger: glob
globs: "manifests/**/*.yaml"
paths:
  - "manifests/**/*.yaml"
---

# Manifests: how to write them

One resource per file, at `manifests/<module>/<kinds>/<kebab-name>.yaml` (`models/`, `enums/`, `custom-field-types/`, `dtos/`, `errors/`, `repositories/`, `ports/`, `use-cases/`, `queries/`, `controllers/`). Every manifest has `kind`, `name`, `module` and `description`, a sentence in English. The fields of each kind are in `docs/kinds/<kind>.md`, the types a field can have in `docs/types.md`.

- Declare **before** you reference. A use case needs its DTO, its errors and its repository declared; `pnpm validate` fails on a name that does not exist.
- Every error a use case, query or repository method can return is listed in `output.errors`, and the error is its own `kind: error` manifest.
- A duplicate value is declared on the model, `unique: { fields: ..., error: ... }`, and the database enforces it. Do not check it with a `select` in a use case: two requests at the same time would both pass.
- A field type that repeats (a name, a password) is a `custom_field_type`, written once.
- An input that is a few fields of another DTO uses `extends` and `omit`, not a copy.
- Names are PascalCase with the suffix of the kind (`CreateUserUseCase`, `UsersRepository`) and have no abbreviations. An error is named for what happened (`EmailAlreadyInUse`).
- After an edit: `pnpm validate`, then `pnpm plan`. Read the plan before `pnpm sync`.
