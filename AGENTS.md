# Agent instructions

The `yac` CLI: it generates code from YAML manifests. See [README](README.md).

## Where things are

| Path | What |
|---|---|
| `packages/core` | Language-independent: spec, references, templates, sync |
| `packages/typescript` | Everything about TypeScript |
| `packages/cli` | Commands |
| `docs/` | User documentation: the future site and the agent skill |
| `skills/yac/SKILL.md` | The skill `yac init` installs |
| `agents/` | The agent instructions `yac init` installs |

## Rules

- A change of behaviour changes `docs/` too. Each page has `title`,
  `description` and `order` in its front-matter.
- The data templates receive is public: changing it breaks custom templates.
- No abbreviations in names. Constants in `consts.ts`, types in `types.ts`.
- `if`, `for` and the like always have braces.

## Prove it

`pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test`.

`pnpm lint` needs the [Trunk CLI](https://docs.trunk.io/cli): it runs Biome and
ESLint, which only has the line-break rules.
