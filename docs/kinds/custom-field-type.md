# `custom_field_type`

A field type of your own: a built-in type with rules attached, written once and used by name. When the same rule repeats (every password must have 8 to 128 characters, every name must be filled), you declare it here instead of copying it into each DTO.

## Example

[`manifests/users/custom-field-types/password.yaml`](../../manifests/users/custom-field-types/password.yaml)

```yaml
kind: custom_field_type
name: password
module: users
description: A password in plain text, long enough to be worth hashing.
type: string
min_length: 8
max_length: 128
```

Types that every module needs live in `core`. [`id`](../../manifests/core/custom-field-types/id.yaml) is one: an `integer` with `min: 1`. It is written as `type: id` for the id of a record, in a DTO field, a route param (`userId: id`), a query input (`input: { type: id }`) and the `success` of a use case. Nothing about it is built into the generator.

Use it by its name, as the `type` of a field:

```yaml
- name: password
  description: Password in plain text. It is hashed before it is stored.
  type: password
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `module`, `description` | yes | |
| `name` | yes | snake_case. It is the `type` a field writes. |
| `type` | yes | A built-in type (`string`, `text`, `email`, `integer`, ...; see [types](../types.md)). |
| `length`, `max_length`, `min_length` | no | Sizes, for `string`, `text` and `email`. `length` is the exact size and cannot go with `max_length`. |
| `regex` | no | A pattern, for `string`, `text` and `email`. |
| `min`, `max` | no | Bounds, for `integer`. |

A field that uses the type may say any of these again, and what it says wins. A `length` or `max_length` on the field replaces the size of the type.

## What it generates

Nothing by itself: it is not code, it is a rule. It changes what the fields that use it generate:

- In a [DTO](dto.md), the zod schema: `password` above becomes `z.string().min(8).max(128)`.
- In a [model](model.md), only the column: a type with `max_length: 100` gives `varchar(100)`. The checks of a request (minimum size, pattern) stay in the DTO, because the entity and the table only hold what the business needs.

Change the type and run `pnpm sync`: every DTO that uses it is rewritten.

## Create one

1. Create `manifests/<module>/custom-field-types/<name>.yaml`.
2. Use its `name` as the `type` of a field.
3. `pnpm validate`: it checks that the base type is built-in, and that the rules fit it (a `regex` on an `integer` is refused).
