---
trigger: glob
globs: "{src,tests,migrations}/**/*.ts"
paths:
  - "src/**/*.ts"
  - "tests/**/*.ts"
  - "migrations/**/*.ts"
---

# Generated code: what you may edit

Most files here are written by `pnpm sync` from the manifests. Do not create by hand a file the generator writes: declare it in `manifests/` (see `.claude/rules/manifests.md`) and run `pnpm sync`.

- A change of **structure** (a field, a dependency, a route, an error, a table) goes in the manifest. A hand edit of it is lost, or becomes a conflict at the next `sync`.
- A change of the **body** of a method is yours: edit the file. The next `sync` keeps it (a three-way merge).
- The open places are `// TODO: business rule` (use case, repository method), `// TODO: read it with this.database` (query) and `// TODO: write the handler` (a controller method with `handler: custom`), each with an `it.todo` test or a stub test. Write the body, return the declared errors (do not throw), and replace the `it.todo` with real tests.
- `migrations/` and `.generator/` are written by `sync`: never edit them.
- `sync` exits with 1 and leaves `<<<<<<< mine` markers when you and the generator changed the same lines. Fix the markers, then run `sync` again.
- A migration that drops a column or a table needs `pnpm sync --allow-destructive`. Do not pass it without asking.
- Before you change or remove a resource: `pnpm get-references <kind>.<module>.<Name>`.
- The few hand-written files are listed in `docs/how-it-works.md`, "What is hand-written".
