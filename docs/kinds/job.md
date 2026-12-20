# `job`

> **Not implemented.** The generator of this example does not read `job` manifests yet. This page only shows what one looks like, so you can see how another kind fits the same pattern.

A background operation: the same idea as a [use case](use-case.md), but it is started by a queue or a schedule instead of a request. The job holds the work and knows nothing about the queue; a [worker](worker.md) runs it.

## Example

`manifests/users/jobs/send-welcome-email.yaml` (not part of the example app)

```yaml
kind: job
name: SendWelcomeEmailJob
module: users
description: Sends the welcome e-mail to a user who has just signed up.
input: SendWelcomeEmailDTO
output:
  success: void
  errors:
    - UserNotFound
dependencies:
  - UsersRepository
  - Mailer
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` is PascalCase and ends in `Job`. |
| `input` | no | A [dto](dto.md). A job that a schedule starts takes nothing. |
| `output.success` | no (`void`) | `void`, or a type, as in a [use case](use-case.md). |
| `output.errors` | no | The [errors](error.md) it can return. A worker ends the job without a retry for these only if it lists them. |
| `dependencies` | no | [Repositories](repository.md) and [ports](port.md), injected in the constructor. |

## What it would generate

A class with `execute(input): ResultAsync<void, UserNotFound | Error>` that receives its dependencies, a test skeleton and a `// TODO: business rule`, the same as a use case. `pnpm validate` would check the DTO, the errors and the dependencies.
