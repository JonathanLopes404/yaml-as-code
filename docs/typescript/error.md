---
title: error in TypeScript
description: The class generated for an error.
order: 23
---

# `error` in TypeScript

What the manifest means is in [`error`](../spec/error.md). It generates a class
that extends `Error`:

```ts
export class OrderCodeAlreadyInUse extends Error {
  constructor(
    /** The repeated code. */
    readonly code: string,
  ) {
    super('Order code already in use')
    this.name = 'OrderCodeAlreadyInUse'
  }
}
```

A field that is not `required` is `T | null`.
