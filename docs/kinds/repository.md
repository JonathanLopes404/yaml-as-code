# `repository`

How a [model](model.md) is saved and read. It is a port (an interface the use cases depend on) plus a Kysely implementation that extends a base repository.

## Example

[`manifests/orders/repositories/orders.yaml`](../../manifests/orders/repositories/orders.yaml)

```yaml
kind: repository
name: OrdersRepository
module: orders
description: Persistence of orders and of their tags.
model: Order
methods:
  - name: linkTags
    description: Put tags on an order; a tag that is already on it is kept.
    input: LinkOrderTagsDTO
    output:
      success: void
      errors:
        - TagNotFound
```

A repository with no `methods` (like [`users`](../../manifests/users/repositories/users.yaml)) only has the methods of the base repository.

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` is PascalCase and ends in `Repository`. |
| `model` | yes | The [model](model.md) it persists. |
| `methods` | no | Queries beyond the base ones, below. |

Each method:

| Field | Required | Meaning |
|---|---|---|
| `name`, `description` | yes | |
| `input` | no | What the method takes, as the parameter `input`: the name of a [DTO](dto.md), or `type: email` for a built-in type. |
| `output` | yes | `void`, or `success` (a built-in type, a [custom field type](custom-field-type.md) such as `id`, `void` or the name of a model), with `nullable: true` for `T \| null` and the `errors` it may fail with. The same shape as the output of a [use case](use-case.md). |

Every repository already has the methods of the base repository, without declaring them: `findById`, `exists`, `save` (inserts a new entity, updates one that has an id) and `delete`.

## What it generates

| File | What |
|---|---|
| `src/modules/users/repositories/users/index.ts` | The interface `UsersRepository extends BaseRepository<User>` and its token `UsersRepositoryToken`. |
| `src/infra/repositories/kysely/users/users.ts` | `KyselyUsersRepository extends KyselyBaseRepository`: which table, which mapper, and a stub for each declared method. |
| `src/infra/repositories/kysely/users/users.mapper.ts` | `UsersMapper`: row (camelCase: `passwordHash`) to entity and back. |
| `tests/integration/infra/repositories/kysely/users/users.test.ts` | Tests of the base methods against PGlite (Postgres in memory), and an `it.todo` per declared method. |
| `src/main/container/index.ts` | Binds the token to the class (rebuilt from all the repositories). |

## What you write

The body of each declared method. The generated stub:

```ts
linkTags(input: LinkOrderTagsDTO): ResultAsync<void, TagNotFound | Error> {
  // TODO: business rule
  return errAsync(new Error('linkTags is not implemented'))
}
```

and what it became ([`orders.ts`](../../src/infra/repositories/kysely/orders/orders.ts)): an insert into `orders.orderTags`, where a foreign key violation (`23503`) becomes `TagNotFound`.

## Duplicates: the database decides

A use case should not ask "is this e-mail taken?" and then insert: two requests at the same time can both get "no". The [model](model.md) declares the constraint and the error it means:

```yaml
unique:
  fields: email
  error: EmailAlreadyInUse
```

The migration creates the constraint (`users_email_key`). The port becomes `BaseRepository<User, EmailAlreadyInUse>`, so `save` is typed `ResultAsync<User, EmailAlreadyInUse | Error>`, and the Kysely class gets the map from the constraint name to the error:

```ts
protected readonly uniqueErrors = {
  users_email_key: () => new EmailAlreadyInUse(),
}
```

When Postgres refuses an insert with `23505` (`unique_violation`), `KyselyBaseRepository.save` looks the constraint up in that map and returns the error; any other failure is the `Error` as it is. Without `error:` in the model, a duplicate is a plain `Error`.

## The base repository

[`src/infra/repositories/kysely/base.ts`](../../src/infra/repositories/kysely/base.ts) is hand-written and shared by every repository. It holds the code that would otherwise be repeated in each one: `findById`, `exists`, `save` and `delete`, all returning `ResultAsync`, and the conversion through the mapper. A generated repository only says which table and mapper to use. Its port is [`BaseRepository`](../../src/modules/core/repositories/base.ts).

## Edit it

Add a method to `methods`: the port gets the signature, the implementation gets a new stub (your other bodies stay), and the test gets another `it.todo`. Rename or change a parameter: the port and the stub change; your body is merged, and the compiler tells you where it no longer fits.

## Create one

1. You need a [model](model.md).
2. Create `manifests/<module>/repositories/<name>.yaml` with `model:`.
3. Use it as a dependency of a [use case](use-case.md).
