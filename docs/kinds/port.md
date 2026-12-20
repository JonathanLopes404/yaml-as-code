# `port`

A capability that comes from outside the domain: hashing, sending e-mail, storing files, calling another service. The domain declares the contract; an adapter, written by hand, implements it.

## Example

[`manifests/core/ports/password-hasher.yaml`](../../manifests/core/ports/password-hasher.yaml)

```yaml
kind: port
name: PasswordHasher
module: core
description: Turns a password into a hash that is safe to store.
methods:
  - name: hash
    description: Hash a password.
    input:
      type: string
    output:
      success: string
```

## Fields

`kind`, `name`, `module`, `description`, and `methods` (at least one), with the same fields as the methods of a [repository](repository.md#fields): `name`, `description`, `input` and `output`.

## What it generates

`src/modules/core/ports/password-hasher/index.ts`

```ts
export const PasswordHasherToken = Symbol('PasswordHasher')

/** Turns a password into a hash that is safe to store. */
export interface PasswordHasher {
  /** Hash a password. */
  hash(input: string): ResultAsync<string, Error>
}
```

Only the contract. Every method returns a `ResultAsync`, so a failure is a value, not an exception.

## A method that runs a callback

A method that takes a function and answers what the function answers, like a transaction, is declared with `input: { type: callback }` and `output: callback_result`. It may list `errors` the port adds of its own. [`manifests/core/ports/transaction.yaml`](../../manifests/core/ports/transaction.yaml):

```yaml
kind: port
name: Transaction
module: core
description: Runs database operations atomically, committing when the callback succeeds and rolling back when it fails.
methods:
  - name: execute
    description: Run a callback inside one database transaction.
    input:
      type: callback
    output: callback_result
```

```ts
export interface Transaction {
  /** Run a callback inside one database transaction. */
  execute<T, E>(callback: () => ResultAsync<T, E>): ResultAsync<T, E | Error>
}
```

`callback_result` is only valid with a `callback` input.

## What you write

1. The adapter, in `src/infra`: [`ScryptPasswordHasher`](../../src/infra/crypto/scrypt-password-hasher.ts) implements `PasswordHasher` with `node:crypto`.
2. Its binding, in [`src/main/container/core/adapters.ts`](../../src/main/container/core/adapters.ts):

```ts
container.register(PasswordHasherToken, { useClass: ScryptPasswordHasher })
```

The tool does not write the adapter because there is nothing to standardize: how to hash is a decision. Swapping scrypt for another algorithm is a change in one file; the use case does not know.

## Edit it

Add or change a method: the interface changes, and the compiler fails in the adapter until it matches.

## Create one

1. Create `manifests/<module>/ports/<name>.yaml`.
2. List it in the `dependencies` of the use cases that need it.
3. Write the adapter and register it in the `adapters.ts` of its module (`src/main/container/<module>/`).
