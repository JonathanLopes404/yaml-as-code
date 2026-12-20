# `dto`

A data contract: the shape of what enters a use case, and the schema that validates it at the edge.

## Example

[`manifests/users/dtos/create-user.yaml`](../../manifests/users/dtos/create-user.yaml)

```yaml
kind: dto
name: CreateUserDTO
module: users
description: The data needed to create a user.
fields:
  - name: name
    description: Full name.
    type: person_name

  - name: email
    description: E-mail, used to sign in.
    type: email

  - name: password
    description: Password in plain text. It is hashed before it is stored.
    type: password

  - name: role
    description: What the user is allowed to do. A member when absent.
    type: user_role
    default: member

  - name: birthDate
    description: Day the user was born.
    type: date
    required: false
```

## Fields

The types you can use, and the options each one accepts, are in [types](../types.md). A DTO field has everything a [model](model.md#fields) field has (`name`, `description`, `type`, `required`, the sizes), plus the rules that only a request needs.

| Field | Effect in the schema |
|---|---|
| `type: email` | `z.email()`, capped at 255 |
| `type: string` | `z.string()`, capped at 255 unless you say otherwise |
| `length: n` | The exact size: `.length(n)` |
| `min_length: n` | `.min(n)` |
| `max_length: n` | `.max(n)` (and the size of the column) |
| `regex: '...'` | `.regex(/.../)`, for `string`, `text` and `email` |
| `min: n`, `max: n` | `.min(n)`, `.max(n)`, for `integer` |
| `default: value` | `.default(value)`: an absent value becomes it, and the property is no longer `\| null`. For an enum, the `value` of a member. |
| `type: integer` | `z.int()` |
| `type: id` | `z.int().min(1)`: the [custom field type](custom-field-type.md) `id` of the `core` module |
| `type: date` | `z.coerce.date()`: a string such as `2026-01-31` becomes a `Date` |
| `type: <enum>` | `z.enum(Enum)` |
| `type: <custom type>` | The rules of a [`custom_field_type`](custom-field-type.md) |
| `required: false` | `.nullable().default(null)`: an absent value becomes `null` |
| `type: array` | `z.array(<items>)`, with `.min(n)` and `.max(n)` from `min_items` and `max_items` |

`length` and `max_length` are exclusive. A `default` must fit the type, and dates have none; `pnpm validate` says so.

### Arrays

A DTO field can be a list. `type: array` takes `items.type`, which can be a built-in type, an enum or a custom field type, and optionally `min_items` and `max_items`. An absent list can become empty with `default: []`:

```yaml
  - name: tagIds
    description: Ids of the tags to put on the order.
    type: array
    items:
      type: id
    max_items: 10
    default: []
```

It generates `tagIds: number[]` and `tagIds: z.array(z.int()).max(10).default([])`. This is in [`create-order.yaml`](../../manifests/orders/dtos/create-order.yaml). An array is only valid in a DTO, not in a model, and not an array of arrays; `pnpm validate` says so.

Rules that repeat (a password, a name, a code) go in a [custom field type](custom-field-type.md), so they are written once.

## Extend another DTO

A DTO can start from others with `extends` and drop some of their fields with `omit`. Its own `fields` are added, and win when the name is the same.

The example app lists users page by page. The page number and size are in a DTO of the `core` module, and the query's DTO only extends it:

[`manifests/core/dtos/pagination.yaml`](../../manifests/core/dtos/pagination.yaml) has `page` and `pageSize`, each with a `min`, a `max` and a `default`.

[`manifests/users/dtos/list-users.yaml`](../../manifests/users/dtos/list-users.yaml)

```yaml
kind: dto
name: ListUsersDTO
module: users
description: Which page of users to list.
extends: PaginationDTO
```

A DTO with `extends` needs no `fields`. When it has some, they are added to the inherited ones. To drop an inherited field, name it in `omit`. This one (not part of the example app) is the sign-up form, which is the creation DTO without the role:

```yaml
kind: dto
name: SignUpDTO
module: users
description: The data a person sends to sign up. They cannot pick their own role.
extends: CreateUserDTO
omit:
  - role
fields:
  - name: acceptedTerms
    description: Whether the person accepted the terms of use.
    type: boolean
```

| Key | Meaning |
|---|---|
| `extends: Name` | Inherit every field of that DTO. A list (`[A, B]`) inherits from several, in order. |
| `omit: [field]` | Drop an inherited field. With several bases write `Base.field`. |

The schema is built on the one of the base, so a rule changed there reaches every child; the type is whatever the schema infers. `ListUsersDTO` is just `paginationSchema`; `SignUpDTO` above would be:

```ts
export const signUpSchema = createUserSchema.omit({ role: true }).extend({
  acceptedTerms: z
    .boolean()
    .describe('Whether the person accepted the terms of use.'),
})
```

`pnpm validate` rejects an unknown base, a cycle, an `omit` of a field the base does not have (or that the DTO declares itself), and an `omit` without `extends`.

## What it generates

`src/infra/zod/schemas/users/create-user.ts`: the schema the route uses. It is the source of truth: it validates the request, and the type comes from it. The description of each field is kept with `.describe()`.

```ts
export const createUserSchema = z.strictObject({
  name: z.string().min(1).max(255).describe('Full name.'),

  email: z.email().max(255).describe('E-mail, used to sign in.'),

  password: z.string().min(8).max(128).describe('Password in plain text. It is hashed before it is stored.'),

  role: z.enum(UserRole).default(UserRole.MEMBER).describe('What the user is allowed to do. A member when absent.'),

  birthDate: z.coerce.date().nullable().default(null).describe('Day the user was born.'),
})
```

`src/modules/users/dtos/create-user.ts`: the type the use case receives, which is only the inferred type of the schema, so the two cannot disagree.

```ts
import type { z } from 'zod'
import type { createUserSchema } from '@/infra/zod/schemas/users/create-user'

/** The data needed to create a user. */
export type CreateUserDTO = z.infer<typeof createUserSchema>
```

`z.strictObject` rejects unknown keys.

## Edit it

Add, remove or change a field and run `pnpm sync`: the schema and the type are rewritten together, so they cannot drift. Then `pnpm typecheck` shows the hand-written places that build this DTO.

## Create one

1. Create `manifests/<module>/dtos/<name>.yaml`. By convention the name ends in `DTO`: the file is named without the suffix (`CreateUserDTO` becomes `create-user.ts`).
2. Reference it as the `input` of a [use case](use-case.md) and as the `schema.body` of a [controller](controller.md) method.
