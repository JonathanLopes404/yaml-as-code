## YAML as Code

Part of the code of this project is **generated from the YAML manifests** in
`manifests/`. The manifests are the source of truth.

- Before writing or changing code by hand, check whether a manifest can declare
  it. If it can, edit the manifest, then run `yac check`, `yac plan` and
  `yac sync`.
- The [yac skill](.claude/skills/yac/SKILL.md) has the workflow and the
  documentation of everything a manifest can declare.

Rules, each for the files it covers:

- [`manifests`](.claude/rules/manifests.md): how to write a manifest.
- [`generated-code`](.claude/rules/generated-code.md): what you may edit by hand.
