# YAML as Code

Declare what should exist in YAML, and let `yac` generate the code from
templates.

The documentation is in [`docs/`](docs/index.md). It is also the content of the
future site and of the skill that `yac init` installs for AI agents.

| Package | What it is |
|---|---|
| [`packages/core`](packages/core) | Spec, validation, templates, plan and sync |
| [`packages/typescript`](packages/typescript) | The TypeScript templates and their data |
| [`packages/cli`](packages/cli) | The `yac` command |

## Develop

```bash
pnpm install
pnpm build
pnpm test
pnpm typecheck
pnpm lint
node packages/cli/dist/bin.js --root /path/to/project check
```

Not published to npm yet.

## License

MIT.
