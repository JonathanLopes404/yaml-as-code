---
title: model
description: An entity, its fields and relationships.
order: 6
---

# `model`

An entity. It generates the code of the entity and its test.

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
| `description` | yes | Becomes the comment of the entity |
| `fields` | yes, without `extends` | At least the primary key |
| `relationships` | no | Links to other models |
| `extends` | no | A model to [inherit from](#extends) |
| `table` | no | Table name. Default: the plural of the name, `users` |
| `unique` | no | Values that cannot repeat in the [database](../database.md) |

## Fields

| Property | Default | Meaning |
|---|---|---|
| `name` | | camelCase; `props` and `constructor` are reserved |
| `description` | | Becomes the comment of the property |
| `type` | | A native type, a [custom field type](custom-field-type.md) or an [enum](enum.md) |
| `required` | `true` | `false` lets the property be null |
| `primary_key` | `false` | Exactly one field of the model has it |
| `default` | | The value a new record starts with |

The primary key is `integer`, `uuid` or `string`. It is optional when creating,
because the database or your code may give it later.

## Native types

| Type | What it holds |
|---|---|
| `string` | Text |
| `integer` | A whole number |
| `boolean` | True or false |
| `uuid` | A UUID |
| `date` | A day |
| `datetime` | A day and time |

## Default

```yaml
  - name: status
    description: Current status.
    type: OrderStatus
    default: OPEN
  - name: createdAt
    description: When it was created.
    type: datetime
    default: now
```

It takes a text, a number, a boolean, the **name** of an enum value, or `now`
(only for `date` and `datetime`). Creating does not ask for the property: a new
record always starts with the default, which is also the default of the column.
A stored record is rebuilt with the value it has. A primary key and a `uuid`
take no default.

`now` is applied when the record is created; updating an `updatedAt` later is up
to your code.

## Unique

```yaml
unique:
  - fields: code
    error: OrderCodeAlreadyInUse
  - fields: [user, number]
```

| Property | Required | Meaning |
|---|---|---|
| `fields` | yes | A name, or a list of names that are unique together. A name is a field or a `belongs_to` |
| `error` | no | A [reference](references.md) to the [error](error.md) that a repeated value stands for |

The `save` of a [repository](repository.md) returns the `error` when the value
is repeated. Its fields are filled from the entity being saved, by name: a
field of the model, or `<relationship>Id`. `yac check` refuses an error with a
required field that the model cannot fill; an optional one gets `null`.

## Extends

```yaml
kind: model
name: Admin
module: users
description: A person who runs the system.
extends: User
fields:
  - name: level
    description: Level.
    type: integer
    default: 1
```

`Admin` has the fields, relationships and `unique` of `User`, plus its own. It
cannot declare one of them again. The generated code inherits too, so what you
write in `User` works on an `Admin`. Both are tables; see
[inheritance in the database](../database.md#inheritance).

## Value rules

`length`, `min_length`, `max_length` and `regex` are for `string`; `min` and
`max` are for `integer`. `check` validates them. A [dto](dto.md) enforces them;
**the entity does not yet**.

## Relationships

```yaml
relationships:
  - name: user
    description: Buyer.
    type: belongs_to
    model: users.User
  - name: tags
    description: Labels.
    type: has
    model: [Tag]
```

`belongs_to` adds `<name>Id` to the entity, with the type of the primary key of
the other model. `required: false` makes it nullable.

`has` with one model does exactly the same: pick the word that reads better.

`has` with a list is many to many. The database gets a join table
(`order_tags`), and the entity does not change. Declare it on one side only, and
not between models of the same name.

| Property | Required | Meaning |
|---|---|---|
| `name` | yes | camelCase: `company` gives `companyId` |
| `description` | yes | Comment of the property |
| `type` | yes | `belongs_to` or `has` |
| `model` | yes | A [reference](references.md) to a model, or `[Model]` with `has` |
| `required` | no (`true`) | Not for many to many |

A property that is not listed here is an error.
