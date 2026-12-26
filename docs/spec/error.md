---
title: error
description: Something that can go wrong for a business reason.
order: 10
---

# `error`

A domain error. It generates the error and a test.

```yaml
kind: error
name: OrderCodeAlreadyInUse
module: orders
description: Another order already has this code.
fields:
  - name: code
    description: The repeated code.
    type: string
```

| Property | Required | Meaning |
|---|---|---|
| `kind` | yes | `error` |
| `name` | yes | PascalCase. It is the name of the error, as you write it |
| `module` | yes | Lowercase, dots for a submodule |
| `description` | yes | Becomes the comment of the error |
| `fields` | no | What the error carries |

The message is the name in words, without a final `Error`. It is fixed, for
logs: what varies goes in the fields, never in the text.

## Fields

| Property | Default | Meaning |
|---|---|---|
| `name` | | camelCase; `cause`, `message`, `name` and `stack` are reserved |
| `description` | | Becomes the comment of the property |
| `type` | | A native type, a [custom field type](custom-field-type.md) or an [enum](enum.md) |
| `required` | `true` | `false` lets the property be null |

The [value rules](model.md#value-rules) of a model field are accepted too.

A model names an error in [`unique`](model.md#unique).
