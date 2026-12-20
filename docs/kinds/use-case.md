# `use_case`

A command: one operation that changes state. It receives a [DTO](dto.md), uses repositories and ports, and returns either a value or one of its declared [errors](error.md).

## Example

[`manifests/users/use-cases/create-user.yaml`](../../manifests/users/use-cases/create-user.yaml)

```yaml
kind: use_case
name: CreateUserUseCase
module: users
description: Creates a user with a hashed password.
input: CreateUserDTO
output:
  success: id
  errors:
    - EmailAlreadyInUse
dependencies:
  - UsersRepository
  - PasswordHasher
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` is PascalCase and ends in `UseCase`. |
| `input` | yes | A [dto](dto.md). |
| `output.success` | yes | `void`, `string`, `boolean` or a [custom field type](custom-field-type.md): `id` (a `number`) in the example. |
| `output.errors` | no | The [errors](error.md) it can return. |
| `dependencies` | no | [Repositories](repository.md) and [ports](port.md), injected in the constructor. |

## What it generates

`src/modules/users/use-cases/create-user.ts`: the class with its constructor injection and the signature, and a stub.

```ts
@injectable()
export class CreateUserUseCase {
  constructor(
    @inject(UsersRepositoryToken)
    private readonly usersRepository: UsersRepository,
    @inject(PasswordHasherToken)
    private readonly passwordHasher: PasswordHasher,
  ) {}

  execute(
    input: CreateUserDTO,
  ): ResultAsync<number, EmailAlreadyInUse | Error> {
    // TODO: business rule
    return errAsync(new Error('CreateUserUseCase is not implemented'))
  }
}
```

and `tests/unit/modules/users/use-cases/create-user.test.ts`, an `it.todo`.

## What you write: the business rule

This is the part that is *not* generated, because it is the part that is not the same every time. In [the example](../../src/modules/users/use-cases/create-user.ts):

```ts
return this.passwordHasher
  .hash(input.password)
  .andThen((passwordHash) =>
    this.usersRepository.save(
      User.create({ /* name, email, passwordHash, role: input.role ?? UserRole.MEMBER … */ }),
    ),
  )
  .map((user) => user.id as number)
```

There is no "is this e-mail taken?" query before the insert: two requests at the same time could both pass it. The table has a unique constraint, and the [model](model.md) says which error it means (`unique: { fields: email, error: EmailAlreadyInUse }`), so `save` returns `EmailAlreadyInUse` when the database refuses the duplicate.

Rules like "the role is a member when none is given" live here, and in the entity, never in the controller. Its tests, in [`create-user.test.ts`](../../tests/unit/modules/users/use-cases/create-user.test.ts), replace the `it.todo`.

## Several writes, one transaction

When a use case writes to more than one place, wrap the writes in `Transaction`, a [`port`](port.md) declared in [`manifests/core/ports/transaction.yaml`](../../manifests/core/ports/transaction.yaml). Its method takes `input: { type: callback }` and answers `output: callback_result`: the generator writes `execute<T, E>(callback)`, which gives back what the callback gives back. Name it in `dependencies` like any port. [`CreateOrderUseCase`](../../src/modules/orders/use-cases/create-order.ts) does so:

```ts
this.transaction.execute(() => this.place(input))
```

`place` saves the order and links its tags. If any step fails, nothing is kept: the transaction rolls back and the use case returns the error. The repositories need no change: the Kysely transaction travels in an `AsyncLocalStorage` ([`context.ts`](../../src/infra/kysely/transaction/context.ts)) and `KyselyBaseRepository` takes its connection from there, so every repository called inside the callback joins the transaction. Nested transactions are refused. Do the checks that only read (is the user there? is the code free?) before opening it.

## Edit it

- **A new dependency:** add it to `dependencies`. The constructor and the imports change; your body is merged around them.
- **A new error:** declare it ([error](error.md)), list it in `output.errors`. The return type widens; return it where it applies.
- **A different input:** change `input`, or the DTO itself.

## Create one

1. Create the [DTO](dto.md) and the [errors](error.md) it needs.
2. Create `manifests/<module>/use-cases/<name>.yaml`.
3. `pnpm sync`, then write the body and replace the `it.todo`.
4. Expose it with a [controller](controller.md) method.

See [the tutorial](../tutorial.md#2-create-new-manifests) for a full example.
