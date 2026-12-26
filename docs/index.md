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

These are the kinds:

| Kind | Declares |
|---|---|
| [`module`](spec/module.md) | A part of the project, and its submodules |
| [`model`](spec/model.md) | An entity |
| [`enum`](spec/enum.md) | A set of values |
| [`custom_field_type`](spec/custom-field-type.md) | A field type with a name and rules |
| [`error`](spec/error.md) | A domain error |
| [`dto`](spec/dto.md) | Data that goes in or out, and its validation |
| [`repository`](spec/repository.md) | How a model is stored |
| [`query`](spec/query.md) | A read shaped for who asks |

With `database: postgres`, models also become [tables and
migrations](database.md), and repositories and queries get their
implementation.

## Languages

The pages of the kinds say what a manifest means, in any language. What is
generated is in the pages of each language:

| Language | `language` in `yac.yaml` | Start here |
|---|---|---|
| [TypeScript](typescript/index.md) | `typescript` | [Getting started](typescript/getting-started.md) |
