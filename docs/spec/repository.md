---
title: repository
description: How a model is stored and read.
order: 12
---

# `repository`

The persistence of a [model](model.md). It generates an interface and, with a
[database](../database.md), its implementation. Every method returns a result,
success or failure, instead of throwing.

```yaml
kind: repository
name: UsersRepository
module: users
description: Persistence of users.
model: User
methods:
  - name: findByEmail
    description: The user who signs in with this e-mail.
    input:
      - name: email
        type: string
    output:
      type: User
      nullable: true
```

| Property | Required | Meaning |
|---|---|---|
| `kind` | yes | `repository` |
| `name` | yes | PascalCase. A final `Repository` is left out of the file names |
| `module` | yes | Lowercase, dots for a submodule |
| `description` | yes | Becomes the comment of the interface |
| `model` | yes | A [reference](references.md) to the model |
| `methods` | no | Methods besides the ones every repository has |

## Methods of every repository

The type of `id` is the one of the `primary_key` of the model.

| Method | Gives |
|---|---|
| `findById(id)` | The model, or nothing |
| `exists(id)` | Whether it is there |
| `findAll()` | All of them, with no limit |
| `stream()` | All of them, one at a time |
| `save(model)` | What was saved, or the error of a [`unique`](model.md#unique) |
| `delete(id)` | Nothing |

`save` inserts, or updates the one with the same primary key. When another model
`extends` this one, it first tries to update: the record may be one of the
child, and an insert would copy it into the parent.

## Your methods

| Property | Required | Meaning |
|---|---|---|
| `name` | yes | camelCase, other than the ones above |
| `description` | yes | Becomes the comment of the method |
| `input` | no | A [DTO](dto.md), a model, or a [list of parameters](#input) |
| `output` | yes | What it resolves to |

## Input

One DTO or model, by name:

```yaml
input: CreateUserDTO
```

Or a list of parameters, even when there is only one. The method takes them in
the order they are written.

```yaml
input:
  - name: id
    type: uuid

  - name: data
    type: UpdateUserDTO
```

| Property | Required | Meaning |
|---|---|---|
| `name` | yes | camelCase, not repeated in the method |
| `type` | yes | A native type, a custom field type, an enum, a model or a DTO; `[Type]` for a list |

## Output

| `output` | Meaning |
|---|---|
| `type` | `void`, a native type, a custom field type, an enum, a model or a DTO; `[Type]` for a list |
| `nullable` | The result may be missing |
| `errors` | [Errors](error.md) it may return, besides `Error` |

**You write the body** in the implementation. `yac sync` adds new methods and
keeps what you wrote.
