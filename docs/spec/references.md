---
title: References
description: How one manifest points at another.
order: 9
---

# References

```text
[kind.][module[.submodule].]Name
```

| Form | Example | Where it looks |
|---|---|---|
| Name | `UserRole` | In the module of the manifest that writes it |
| Module and name | `users.UserRole` | In that module |
| Submodule and name | `fiscal.nfe.Document` | In that submodule |
| Kind and name | `enum.UserRole` | In its own module, only that kind |
| Full | `enum.users.UserRole` | Exactly that resource |

## Rules

- **A name without a module never looks elsewhere**, not even in the parent
  module. To reach another module, write it.
- **The property limits the kind.** `model:` takes a model. `type:` takes a
  native type, a custom field type or an enum. `error:` takes an error.
- A module cannot be called `model`, `enum`, `custom_field_type` or
  `error`.
- Two resources of one kind cannot have the same name in one module.
- `yac get-references` takes the full form.
