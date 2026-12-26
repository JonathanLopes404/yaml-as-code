---
title: custom_field_type
description: A field type with a name and rules.
order: 8
---

# `custom_field_type`

A name for a native type and its rules, written once and used by many fields.
It generates no file: the field takes the native type.

```yaml
kind: custom_field_type
name: person_name
module: users
description: The name of a person.
type: string
min_length: 1
max_length: 255
```

| Property | Required | Meaning |
|---|---|---|
| `name` | yes | snake_case, and not the name of a [native type](model.md#native-types) |
| `module` | yes | Lowercase, dots for a submodule |
| `description` | yes | |
| `type` | yes | A native type |
| rules | no | `length`, `min_length`, `max_length`, `regex`, `min`, `max` |
