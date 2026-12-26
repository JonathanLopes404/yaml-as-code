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
- Every [module](module.md) is declared. `yac get-references module.fiscal.nfe`
  lists what is in it.
- **The property limits the kind.** `model:` takes a model. `type:` takes a
  native type, a custom field type or an enum. `error:` takes an error.
- A module cannot be called `module`, `model`, `enum`, `custom_field_type`,
  `error`, `dto`, `repository` or `query`.
- Two resources of one kind cannot have the same name in one module. Different
  kinds can, such as a `model` and a `dto` called `User`.
- When a name may mean more than one of them, `yac check` asks for the kind:
  `model.User` or `dto.User`.
- `yac get-references` takes the full form.
