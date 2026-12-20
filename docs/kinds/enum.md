# `enum`

A fixed set of values. It becomes a TypeScript enum, a validation rule and a native Postgres type.

## Example

[`manifests/users/enums/user-role.yaml`](../../manifests/users/enums/user-role.yaml)

```yaml
kind: enum
name: UserRole
module: users
description: What a user is allowed to do.
values:
  - name: ADMIN
    value: admin
    description: Manages other users.

  - name: MEMBER
    value: member
    description: A regular user.
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` is PascalCase. |
| `values` | yes | At least one. |
| `values[].name` | yes | UPPER_CASE, the member of the TypeScript enum. |
| `values[].value` | yes | What the database and the JSON keep. |
| `values[].description` | no | Comment of the member. |

## Use it

Name it in snake_case as the `type` of a field of a [model](model.md) or a [dto](dto.md):

```yaml
  - name: role
    description: What the user is allowed to do.
    type: user_role
```

## What it generates

| File | What |
|---|---|
| `src/modules/users/enums/user-role.ts` | `export enum UserRole { ADMIN = 'admin', MEMBER = 'member' }` |
| `migrations/<timestamp>_create_type_user_role.ts` | `withSchema('users').createType('user_role').asEnum([...])`: the type lives in the schema of its module. It runs before the table that uses it. |

A DTO field of this type gets `z.enum(UserRole)` in its schema.

## Edit it

- **Add a value:** a new item in `values`. `pnpm sync` writes an `add_values_user_role` migration (`alter type … add value`).
- **Remove a value:** refused. Postgres cannot drop a value from an enum type; write the migration by hand.

## Create one

1. Create `manifests/<module>/enums/<name>.yaml`.
2. Use it as the `type` of a field (snake_case of the name).
3. `pnpm sync`.
