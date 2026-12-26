---
title: dto
description: The data that goes in or out of an operation, and its validation.
order: 11
---

# `dto`

The data an operation takes or gives back. It generates a type and its
validation.

```yaml
kind: dto
name: UserSummaryDTO
module: users
description: A user as shown to a client.
extends: CreateUserDTO
omit: [password, birthDate]
fields:
  - name: id
    description: Identifier.
    type: integer
```

| Property | Required | Meaning |
|---|---|---|
| `kind` | yes | `dto` |
| `name` | yes | PascalCase |
| `module` | yes | Lowercase, dots for a submodule |
| `description` | yes | Becomes the comment of the type |
| `extends` | no | A DTO whose fields this one also has |
| `omit` | no | Inherited fields to leave out. Needs `extends` |
| `fields` | no | At least one field, its own or inherited |

## Fields

| Property | Default | Meaning |
|---|---|---|
| `name` | | camelCase |
| `description` | | Becomes the comment of the field |
| `type` | | A native type, a [custom field type](custom-field-type.md), an [enum](enum.md), `array` or `set` |
| `required` | `true` | `false` accepts `null` or nothing, and gives `null` |
| `default` | | Used when the field is not sent. An enum takes the name of the value; `now` for dates |

The [value rules](model.md#value-rules) of a model field are accepted too.

A `date` or a `datetime` is received as ISO 8601 text.

## `array` and `set`

```yaml
  - name: tagIds
    description: Tags of the order.
    type: set
    items:
      type: uuid
    min_items: 1
```

| Property | Meaning |
|---|---|
| `items.type` | What each item is. An `array` also takes another DTO |
| `items` rules | The value rules of each item |
| `min_items`, `max_items` | How many |

An `array` is a list. A `set` is a list without repeated items: its items
cannot be dates or DTOs. Neither takes a `default`. A DTO cannot contain itself.
