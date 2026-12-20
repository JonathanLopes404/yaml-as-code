# Tutorial

Four exercises, in order. Each one shows the real output of the commands. Run them on a branch (`git switch -c try-it`) so you can throw the changes away with `git restore . && git clean -fd`.

Before you start, `pnpm plan` should say that nothing changed:

```text
  skip     35 resources unchanged
```

The files of this repository were formatted (`pnpm lint:fix`) after the generator wrote them, so for the tool they are files you edited. That is why a resource often shows as `merge` below instead of `update`: it keeps what is on disk and applies only the lines the manifest changed.

## 1. Edit a manifest

Add an optional `phone` to the user. In both `manifests/users/models/user.yaml` and `manifests/users/dtos/create-user.yaml`, before `email`, add:

```yaml
  - name: phone
    description: Phone number, with the country code.
    type: string
    max_length: 20
    required: false

```

Ask what would change:

```bash
pnpm plan
```

```text
  merge    dto/users/CreateUserDTO                         (1 file, my edits are kept)
  merge    model/users/User                                (3 files, my edits are kept)
  merge    repository/users/UsersRepository                (2 files, my edits are kept)
  update   aggregate/users/kysely-types                    (1 file)
  migrate  model/users/User                                (update_table_users)
  skip     31 resources unchanged
```

Read it like this:

- The DTO and the model changed, and so did the repository, whose mapper must read and write `phone`. All three are `merge`: the files were formatted after they were generated, so the tool applies the new lines on top of what is there.
- `aggregate/users/kysely-types` is an `update`: nobody touched that file.
- The model needs a migration. The other thirty-one resources are untouched: their hashes did not change.

Nothing was written yet. Apply it:

```bash
pnpm sync
```

Look at what it did with `git diff`: `phone` is in the entity, the zod schema (the DTO type is inferred from it), the mapper (`phone: row.phone` and `phone: entity.phone`), the table types and the tests. And one new file, `migrations/<timestamp>_update_table_users.ts`:

```ts
export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .withSchema('users')
    .alterTable('users')
    .addColumn('phone', 'varchar(20)')
    .execute()
}
```

Now the part the generator cannot do. Run `pnpm typecheck`:

```text
src/modules/users/use-cases/create-user.ts(29,23): error TS2741: Property 'phone' is missing in type '{ name: string; email: string; passwordHash: string; role: UserRole; birthDate: Date | null; }' but required in type 'NewUserProps'.
```

The compiler points at the one place that needs a decision: what does the use case do with the new field? Pass it on:

```ts
User.create({
  name: input.name,
  email: input.email,
  passwordHash,
  role: input.role,
  phone: input.phone,
  birthDate: input.birthDate,
})
```

and add `phone: null` to the test data (the compiler lists those places too). `pnpm typecheck` and `pnpm test:integration` pass, and `pnpm plan --check` exits with 0.

Undo it before the next exercise.

## 2. Create new manifests

A use case to check that a user exists. It needs a DTO, the use case, and a new method in the controller. The error `UserNotFound` already exists (the `GetUserQuery` uses it). Create these two files:

`manifests/users/dtos/check-user.yaml`

```yaml
kind: dto
name: CheckUserDTO
module: users
description: Which user to check.
fields:
  - name: userId
    description: Id of the user.
    type: id
```

`manifests/users/use-cases/check-user.yaml`

```yaml
kind: use_case
name: CheckUserUseCase
module: users
description: Checks that a user exists.
input: CheckUserDTO
output:
  success: void
  errors:
    - UserNotFound
dependencies:
  - UsersRepository
```

and add a method at the end of `manifests/users/controllers/users.yaml`:

```yaml
  - name: check
    description: Check that a user exists.
    method: PATCH
    route: /check
    schema:
      body: CheckUserDTO
    handler: CheckUserUseCase
    responses:
      200:
        description: The user exists.
      404:
        description: There is no user with this id.
        errors:
          - UserNotFound
```

```bash
pnpm validate
pnpm plan
```

```text
The manifests are valid.
  merge    controller/users/UsersController                (4 files, my edits are kept)
  create   dto/users/CheckUserDTO                          (2 files)
  create   use_case/users/CheckUserUseCase                 (2 files)
  skip     34 resources unchanged
```

`pnpm sync` writes them. The controller is a `merge`: it gets a `check` method, the presenter answers `404` for `UserNotFound`, the route validates the body, and the use case is a stub:

```ts
execute(input: CheckUserDTO): ResultAsync<void, UserNotFound | Error> {
  // TODO: business rule
  return errAsync(new Error('CheckUserUseCase is not implemented'))
}
```

The constructor already receives `usersRepository`, the error types are imported, and a test skeleton with `makeSut` and a mock of the repository is next to it. This is the job for you, or for an AI: only the body.

```ts
execute(input: CheckUserDTO): ResultAsync<void, UserNotFound | Error> {
  return this.usersRepository
    .findById(input.userId)
    .andThen((user) => {
      if (user === null) return errAsync(new UserNotFound())
      return okAsync(undefined)
    })
}
```

(Import `okAsync` too, and change the import of `UserNotFound` to a normal `import`, not `import type`, since the body now uses it as a value.) `PATCH /v1/users/check` now works, and the presenter test, generated with the controller, already covers the `404`.

Run `pnpm sync` once more: because you only edited the body, the tool sees that the generated text did not change, and leaves your file alone:

```text
  skip     37 resources unchanged
```

## 3. Resolve a conflict

A conflict happens when you edit a generated line *and* the manifest changes the same line. Edit the comment above `CheckUserDTO` in `src/modules/users/dtos/check-user.ts` to `/** My words. */`, and change the description in `manifests/users/dtos/check-user.yaml` to `The user to look up.`:

```bash
pnpm sync
```

```text
  conflict dto/users/CheckUserDTO                          (1 file, needs a manual fix)
  skip     36 resources unchanged

Conflicts: fix the markers, then run sync again.
```

The file now holds markers, like a git conflict:

```ts
<<<<<<< mine
/** My words. */
=======
/** The user to look up. */
>>>>>>> generated
export type CheckUserDTO = z.infer<typeof checkUserSchema>
```

The tool refuses to go on while a marker is left:

```text
Resolve the conflicts first (look for <<<<<<<):
  src/modules/users/dtos/check-user.ts
```

Choose one version, delete the markers, run `pnpm sync` again. The lesson: do not edit the lines a manifest generates. Change the manifest.

## 4. A mistake in a manifest

Change `UserNotFound` in the use case manifest to `Nope`:

```text
manifests/users/use-cases/check-user.yaml (CheckUserUseCase): error Nope is not declared
```

Nothing is written. The mistake is caught from the YAML, before there is any code to debug.

## Next

- Read the page of each kind of manifest: [model](kinds/model.md), [enum](kinds/enum.md), [custom field type](kinds/custom-field-type.md), [dto](kinds/dto.md), [error](kinds/error.md), [repository](kinds/repository.md), [port](kinds/port.md), [use-case](kinds/use-case.md), [query](kinds/query.md), [controller](kinds/controller.md). `job` and `worker` ([job](kinds/job.md), [worker](kinds/worker.md)) are not implemented: they are only examples.
- Change a template in `generator/templates` and run `pnpm plan`: every resource of that kind shows as `update`, or as `merge` where the file on disk is not the one the tool wrote (you edited it, or the formatter did). That is how a rule changes in the whole codebase in one run.
