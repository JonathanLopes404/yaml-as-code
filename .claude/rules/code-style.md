---
trigger: glob
globs: "{src,tests,generator}/**/*.ts"
paths:
  - "src/**/*.ts"
  - "tests/**/*.ts"
  - "generator/**/*.ts"
---

# Code style

- No abbreviations in names: `repository`, not `repo`.
- Constants live in `consts.ts` and types in `types.ts`, never in the same file. No top-level function or constant in an implementation file (use cases, repositories, queries, controllers, presenters).
- Errors are values: return a `ResultAsync`, do not throw. Turn what a library throws into an `Error` with `toError` (`src/modules/core/helpers/errors.ts`).
- Import a module through its alias (`@users/...`, `@core/...`). The generator adds the alias of a new module. Files outside the modules use `@/`.
- `if`, `for` and the like always have braces.
- Biome formats and organizes the imports: `pnpm lint:fix`.
