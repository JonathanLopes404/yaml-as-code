# `error`

A domain error: something that can go wrong for a business reason. Use cases return it instead of throwing; the presenter turns it into a status.

## Example

[`manifests/users/errors/email-already-in-use.yaml`](../../manifests/users/errors/email-already-in-use.yaml)

```yaml
kind: error
name: EmailAlreadyInUse
module: users
description: Another user already registered with this e-mail.
```

## Fields

`kind`, `name`, `module` and `description`. Nothing else.

## What it generates

`src/modules/users/errors/email-already-in-use.ts`

```ts
/** Another user already registered with this e-mail. */
export class EmailAlreadyInUse extends Error {
  constructor() {
    super('Email already in use')
    this.name = 'EmailAlreadyInUse'
  }
}
```

The message is the name in words. Plus a unit test (`tests/unit/modules/users/errors/email-already-in-use.test.ts`).

## Use it

- In a [use case](use-case.md), under `output.errors`: the return type becomes `ResultAsync<…, EmailAlreadyInUse | Error>`.
- In a [controller](controller.md) method, under the `errors` of a response: the presenter maps the class `EmailAlreadyInUse` to that status (`HttpResponseHelper.fromResultError`) and answers it.

An error nobody declared cannot be used: `pnpm validate` fails.

## Create one

1. Create `manifests/<module>/errors/<name>.yaml`.
2. List it in the use case that returns it, then in the controller response that maps it.
3. `pnpm sync`. The use case now has the error in its return type; write the code that returns it.
