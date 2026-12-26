---
title: dto in TypeScript
description: The zod schema and the type generated for a dto.
order: 24
---

# `dto` in TypeScript

What the manifest means is in [`dto`](../spec/dto.md). It generates a
[zod](https://zod.dev) schema and the type of what the schema returns. The
project needs `zod` installed.

```ts
export const userSummarySchema = z.strictObject({
  /** Identifier. */
  id: z.int().describe('Identifier.'),
})

export type UserSummaryDTO = z.infer<typeof userSummarySchema>
```

A final `DTO` is left out of the file names and of the schema name:
`CreateUserDTO` is in `create-user.ts`, as `createUserSchema`.

| Manifest | TypeScript |
|---|---|
| `date`, `datetime` | `Date`; a `Date` or its ISO 8601 text is accepted |
| `array` | `T[]` |
| `set` | `Set<T>` |
| `required: false` | `T \| null`; nothing sent gives `null` |
