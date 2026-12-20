# `worker`

> **Not implemented.** The generator of this example does not read `worker` manifests yet. This page only shows what one looks like.

The piece that runs one [job](job.md) from a queue. It decides when the job runs (an event, a schedule) and what happens when it fails, so the job stays free of queue concerns.

## Example

A worker runs exactly one job, so it is declared in the manifest of that job, after a `---` and without naming the job. The file below holds the job and its worker (not part of the example app):

`manifests/users/jobs/send-welcome-email.yaml`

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

---

kind: worker
name: SendWelcomeEmailWorker
module: users
description: Sends the welcome e-mail when a user is created.
triggers:
  - event: users.user-created
ignore_errors:
  - UserNotFound
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` is PascalCase and ends in `Worker`. |
| `job` | when declared on its own | The job it runs. Omitted when the worker follows its job after `---`. |
| `triggers` | yes | What starts it: `event: <name>` (the payload is the input of the job) or, for a job with no input, a schedule such as `cron`. |
| `ignore_errors` | no | Errors of the job that end it without a retry. Any other error is thrown, so the queue tries again. |

## What it would generate

The queue consumer: it validates the payload with the schema of the job's input, runs the job, throws on an error that is not ignored, and its test. `pnpm validate` would check that the job has an input when there is an `event`, and that every ignored error is one the job declares.
