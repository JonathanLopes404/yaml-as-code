---
title: YAML as Code
description: Declare what should exist in YAML and let yac generate the code.
order: 1
---

# YAML as Code

You declare what should exist in small YAML files, the **manifests**, and the
`yac` command generates the code from templates.

The generator is an ordinary program: the same manifests always produce the same
code. You, or an AI agent, only write what the templates cannot.

This version generates **TypeScript** from these kinds:

| Kind | Declares |
|---|---|
| [`model`](spec/model.md) | An entity |
| [`enum`](spec/enum.md) | A set of values |
| [`custom_field_type`](spec/custom-field-type.md) | A field type with a name and rules |
| [`error`](spec/error.md) | A domain error |

With `database: postgres`, models also become [tables and
migrations](database.md).

Start with [getting started](getting-started.md).
