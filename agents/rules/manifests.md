---
paths:
  - "manifests/**/*.yaml"
---

# Manifests: how to write them

Each kind of manifest, with its fields, is documented in
`.claude/skills/yac/docs/spec/`. Read the page of the kind before writing it.

- One resource per file. Every manifest has `kind`, `name`, `module` and
  `description`.
- Declare **before** you reference: `yac check` fails on a name that does not
  exist.
- What repeats is declared once and referenced.
- Names have no abbreviations.
- Before you change or remove a resource: `yac get-references <resource>`.
- After an edit: `yac check`, then `yac plan`. Read the plan before `yac sync`.
