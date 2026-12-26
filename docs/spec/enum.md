---
title: enum
description: A set of values.
order: 7
---

# `enum`

```yaml
kind: enum
name: UserRole
module: users
description: What a user may do.
values:
  - name: ADMIN
    value: admin
    description: Manages users.
  - name: MEMBER
    value: member
```

| Property | Required | Meaning |
|---|---|---|
| `name` | yes | PascalCase; `Date`, `Error`, `Omit`, `Partial` and `Pick` are reserved |
| `module` | yes | Lowercase, dots for a submodule |
| `description` | yes | Becomes the comment of the enum |
| `values` | yes | `name` (UPPER_CASE), `value` (text) and optional `description`; names and values do not repeat |

A model field uses it by name: `type: UserRole`.
