---
title: model in TypeScript
description: The classes generated for a model.
order: 22
---

# `model` in TypeScript

What the manifest means is in [`model`](../spec/model.md).

| Type | TypeScript |
|---|---|
| `string` | `string` |
| `integer` | `number` |
| `boolean` | `boolean` |
| `uuid` | `string` |
| `date` | `Date` |
| `datetime` | `Date` |

A property that is not `required` is `T | null`. `create()` takes what a new
record asks for, without the properties with a `default`; `restore()` takes
everything, to rebuild what was stored.

With `extends`, the class and its types inherit:

```ts
export class Admin extends User {}
export interface AdminProps extends UserProps {}
```

`Admin` declares only its own getters, so a method you write in `User` works on
an `Admin`.
