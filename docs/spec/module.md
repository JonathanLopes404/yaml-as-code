---
title: module
description: Modules and submodules, and how they are declared.
order: 5
---

# `module`

A module is a part of your project: `users`, `orders`, `fiscal`. Every other
manifest says which one it is in, with `module`.

```yaml
kind: module
name: users
description: Who signs in.
```

| Property | Required | Meaning |
|---|---|---|
| `kind` | yes | `module` |
| `name` | yes | Lowercase, without dots, and not the name of a kind |
| `description` | yes | What the module is for |
| `parent` | only in a submodule | The path of the module it is inside |

**Every module in use has to be declared**, so a typing mistake in `module:` does
not create a new one. `yac check` says which manifest is missing.

A module generates no file. It decides where the others go: its name is a folder
of the generated code and, with a [database](../database.md), a schema.

## Submodules

A submodule is a module inside another, for a module that grew into parts.

```yaml
kind: module
name: nfe
parent: fiscal
description: Electronic invoices.
```

Its path is `fiscal.nfe`, and that is what the other manifests write:

```yaml
kind: model
name: Document
module: fiscal.nfe
```

The parent is declared too, even if nothing else is in it. A submodule can have
submodules: `parent: fiscal.nfe` makes `fiscal.nfe.events`.

| Path | Folder | Database schema |
|---|---|---|
| `fiscal` | `fiscal` | `fiscal` |
| `fiscal.nfe` | `fiscal/nfe` | `fiscal_nfe` |

A submodule **does not see the names of its parent**. To use one, write it in
full, as in any other module: `fiscal.Certificate`. See
[references](references.md).

## Where the file goes

Anywhere under `manifests/`: what counts is what is written in it. The
convention is one folder for each module, with its `index.yaml`:

```text
manifests/
  fiscal/
    index.yaml        # module fiscal
    nfe/
      index.yaml      # submodule fiscal.nfe
      models/
        document.yaml
```
