---
name: yac
description: Write or change YAML manifests and generate their code with the yac CLI, instead of writing that code by hand. Use whenever a task adds or changes something the manifests declare, or the templates or paths of the generated code.
---

# YAML as Code

This project generates code from the manifests in `manifests/`. They are the
source of truth: a change of structure goes in the manifest, never straight into
a generated file.

## Workflow

1. Write or edit the manifest.
2. `yac check`, and fix every error.
3. `yac plan`, and read what would change.
4. `yac sync`.
5. Run the type check and the tests of the project.

If `sync` reports a conflict, resolve the `<<<<<<<` markers before anything else.
Do not use `--force`, `--allow-destructive` or `--no-migration` without asking:
they overwrite hand edits, drop data or leave the database behind.
Never edit a migration that already ran.

## Read before writing

The documentation is in `docs/`, next to this file:

| Task | Page |
|---|---|
| Entities, fields, relationships, types | [model](docs/spec/model.md) |
| Enums | [enum](docs/spec/enum.md) |
| Named field types | [custom_field_type](docs/spec/custom-field-type.md) |
| Domain errors | [error](docs/spec/error.md) |
| Pointing at another manifest | [references](docs/spec/references.md) |
| Changing what is generated or where | [templates](docs/templates.md) |
| Tables and migrations | [database](docs/database.md) |
| Commands | [commands](docs/commands.md) |
| Merge, conflicts, moved and removed files | [how it works](docs/how-it-works.md) |
