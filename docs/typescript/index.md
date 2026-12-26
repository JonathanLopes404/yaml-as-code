---
title: TypeScript
description: What is generated in TypeScript and what the project needs.
order: 20
---

# TypeScript

| Kind | Generates | The project needs |
|---|---|---|
| [`model`](model.md) | A class, its types and a test | [Vitest](https://vitest.dev) for the test |
| [`enum`](../spec/enum.md) | An `enum` | |
| [`error`](error.md) | A class that extends `Error`, and a test | Vitest for the test |
| [`dto`](dto.md) | A schema and its type | [zod](https://zod.dev) |
| [`repository`](repository.md) | An interface and its implementation | [neverthrow](https://github.com/supermacro/neverthrow), [Kysely](https://kysely.dev) |
| [`query`](query.md) | An interface and the class you write | neverthrow, Kysely |

A [module](../spec/module.md) and a
[custom field type](../spec/custom-field-type.md) generate no file.
Implementations need a [database](database.md).

Start with [getting started](getting-started.md).
