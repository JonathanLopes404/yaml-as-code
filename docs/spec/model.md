---
title: model
description: An entity, its fields and relationships.
order: 6
---

# `model`

An entity. It generates a class, its types and a test.

```yaml
kind: model
name: User
module: users
description: A person who can sign in.
fields:
  - name: id
    description: Identifier.
    type: uuid
    primary_key: true
  - name: name
    description: Full name.
    type: person_name
  - name: role
    description: What the user may do.
    type: UserRole
  - name: birthDate
    description: Day of birth.
    type: date
    required: false
relationships:
  - name: company
    description: Where the user works.
    type: belongs_to
    model: companies.Company
```

| Property | Required | Meaning |
|---|---|---|
| `kind` | yes | `model` |
| `name` | yes | PascalCase |
| `module` | yes | Lowercase. A dot makes a submodule: `fiscal.nfe` |
| `description` | yes | Becomes the comment of the class |
| `fields` | yes | At least the primary key |
| `relationships` | no | Links to other models |

## Fields

| Property | Default | Meaning |
|---|---|---|
| `name` | | camelCase; `props` and `constructor` are reserved |
| `description` | | Becomes the comment of the property |
| `type` | | A native type, a [custom field type](custom-field-type.md) or an [enum](enum.md) |
| `required` | `true` | `false` makes the property `T \| null` |
| `primary_key` | `false` | Exactly one field of the model has it |

The primary key is `integer`, `uuid` or `string`. It is optional in `create()`,
because the database or your code may give it later.

## Native types

| Type | TypeScript |
|---|---|
| `string` | `string` |
| `integer` | `number` |
| `boolean` | `boolean` |
| `uuid` | `string` |
| `date` | `Date` |
| `datetime` | `Date` |

## Value rules

`length`, `min_length`, `max_length` and `regex` are for `string`; `min` and
`max` are for `integer`. `check` validates them, but **no generated code
enforces them yet**.

## Relationships

`belongs_to` adds `<name>Id` to the entity, with the type of the primary key of
the other model. `required: false` makes it nullable.

| Property | Required | Meaning |
|---|---|---|
| `name` | yes | camelCase: `company` gives `companyId` |
| `description` | yes | Comment of the property |
| `type` | yes | `belongs_to` |
| `model` | yes | A [reference](references.md) to a model |
| `required` | no (`true`) | |

A property that is not listed here is an error.
