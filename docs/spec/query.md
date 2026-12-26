---
title: query
description: A read that does not return entities as they are.
order: 13
---

# `query`

One read, usually shaped for a screen or a client. It generates an interface
with `execute` and, with a [database](../database.md), an implementation where
**you write the query**.

```yaml
kind: query
name: ListUsersQuery
module: users
description: Lists the users, one page at a time.
input: ListUsersDTO
output:
  type: UserSummaryDTO
  paginated: true
```

| Property | Required | Meaning |
|---|---|---|
| `kind` | yes | `query` |
| `name` | yes | PascalCase. A final `Query` is left out of the file names |
| `module` | yes | Lowercase, dots for a submodule |
| `description` | yes | Becomes the comment of the interface |
| `input` | no | A [DTO](dto.md), a model, or a [list of parameters](repository.md#input) |
| `output` | yes | The same as in a [repository method](repository.md#your-methods), and `paginated` |

`paginated: true` makes the result a page of `type`:

| Property | Meaning |
|---|---|
| `data` | The items of the page |
| `pagination.currentPage` | The page |
| `pagination.pageSize` | How many items a page has |
| `pagination.hasNextPage` | Whether there is another one |
