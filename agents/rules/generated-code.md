---
paths:
  - "src/**/*.ts"
  - "tests/**/*.ts"
  - "migrations/**/*.ts"
---

# Generated code: what you may edit

Some of these files are written by `yac sync`: the migrations and the files
listed in `.yac/state.json`. Do not create by hand a file it would write:
declare it in `manifests/` and run `yac sync`.

- A change of what a manifest declares goes in the manifest. A hand edit of it is
  lost, or becomes a conflict at the next `sync`.
- What you add to a generated file, such as a method, is yours: `sync` keeps it
  with a three-way merge.
- On a conflict, resolve the `<<<<<<<` markers before anything else.
- Never edit `.yac/state.json`, `.yac/base/` or a migration that already ran.
- Do not use `--force`, `--allow-destructive` or `--no-migration` without asking:
  they overwrite hand edits, drop data or leave the database behind.
