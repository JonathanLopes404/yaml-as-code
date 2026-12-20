# `model`

A table and its entity. The source of truth for the data: the entity, the Kysely table type and the migrations come from it.

## Example

[`manifests/users/models/user.yaml`](../../manifests/users/models/user.yaml)

```yaml
kind: model
name: User
module: users
description: A person who can sign in.
unique: email
fields:
  - name: name
    description: Full name.
    type: string

  - name: email
    description: E-mail, used to sign in.
    type: email

  - name: passwordHash
    description: Hash of the password. The password itself is never stored.
    type: string

  - name: role
    description: What the user is allowed to do.
    type: user_role

  - name: birthDate
    description: Day the user was born.
    type: date
    required: false
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind` | yes | `model` |
| `name` | yes | PascalCase. The table is its snake_case plural: `User` becomes `users`, `Category` becomes `categories`. |
| `module` | yes | Where the entity goes: `src/modules/<module>`. It is also the Postgres schema of the table: `users.users`. |
| `description` | yes | Becomes the comment of the class. |
| `unique` | no | A field, or a relationship to one record, whose value is unique in the table. A list is one constraint over all of them: `unique: [user, code]`. To say which [error](error.md) `save` returns when the database refuses a duplicate, write it as an object: `unique: { fields: email, error: EmailAlreadyInUse }` (see [repository](repository.md)). |
| `fields` | yes | The columns, below. |

Each item of `fields`:

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | camelCase. The column is the snake_case of it: `passwordHash` becomes `password_hash`. |
| `description` | yes | Becomes the comment of the property. |
| `type` | yes | A built-in type, a [custom field type](custom-field-type.md) or the name of an [enum](enum.md) in snake_case (`user_role`). |
| `required` | no (`true`) | `false` makes the column nullable and the property `T \| null`. |
| `length`, `max_length` | no (`255`) | Size of a `string` or `email` column (`varchar`). Use one of them. |

Built-in types (all the types, and the options of each, are in [types](../types.md)):

| Type | TypeScript | Column |
|---|---|---|
| `string` | `string` | `varchar(n)` |
| `text` | `string` | `text` |
| `email` | `string` | `varchar(n)` |
| `integer` | `number` | `integer` |
| `decimal` | `string` | `numeric(12, 2)` |
| `boolean` | `boolean` | `boolean` |
| `date` | `Date` | `date` |
| `timestampz` | `Date` | `timestamptz` |
| an enum | the enum | a native Postgres enum type |

Every table also gets the columns of [`BaseTable`](../../src/infra/kysely/types/base.ts): `id` (serial primary key), `created_at` and `updated_at`. You do not declare them. Anything else, such as a `status`, you declare as a field of the model. In the code the properties are camelCase (`passwordHash`, `createdAt`): the Kysely `CamelCasePlugin` maps them to the snake_case columns.

## Relationships

A model points at another one with `relationships`. Each entry adds a foreign key column, named `<name>_id`, after the fields.

[`manifests/orders/models/order.yaml`](../../manifests/orders/models/order.yaml) (an order belongs to a user of another module):

```yaml
kind: model
name: Order
module: orders
description: A purchase made by a user.
unique: code
fields:
  - name: code
    description: Public code of the order, such as the one on the receipt.
    type: string
    length: 12
  # …
relationships:
  - name: user
    type: belongs_to
    model: User
```

| Key | Meaning |
|---|---|
| `name` | The column is `<name>_id` (`user_id`), the property `userId`. |
| `type` | `belongs_to` or `has`. Both add the same column; they only change how the description reads. |
| `model` | The model it points at, in this module or in another. |
| `required` | `true` by default. `false` makes the column nullable (`userId: number \| null`). |
| `strict` | `true` by default. `false` keeps the column but not the database foreign key. |
| `through` | Only with a list (see below): the name of the join model. |

The migration references the other table (`.references('users.users.id')`) and is written after the one that creates it, whatever the order of the files. The entity, the Kysely types and the repository mapper get `userId` like any other field.

A relationship to a model that is not declared, or whose column a field already has, is rejected by `pnpm validate`.

### Many to many

A model written in brackets, `model: [Tag]`, means many on both sides: an order has many tags and a tag is on many orders. There is no column on either table. The generator writes a join model of its own, so you do not declare one:

```yaml
relationships:
  - name: user
    type: belongs_to
    model: User
  - name: tags
    type: has
    model: [Tag]
```

`Order` `has [Tag]` as `tags` gives the join model `OrderTag` (`<Model><Name>`, in the singular), or the name in `through`. It is a bare table: `order_tags(order_id, tag_id)`, each column a foreign key, and both columns together are the primary key, so the same link cannot exist twice. It has no `id`, no `created_at` and no entity; only the migration and the Kysely type (`orders.orderTags`) are generated, and you read and write it with Kysely. `required` is not valid with a list, and a model cannot have a list of itself in this example.

The same bare table can be declared by hand with `base: false` on a model: no `id`, no timestamps and no entity, and its columns (its relationships) form the primary key.

## Unique

`unique` sits at the root of the model, not on the field. It takes a name, or a list that is one constraint over all the names (`unique: [user, code]` means one code per user, not a code that is unique alone). A name is a field or a relationship to one record. The table gets `.addUniqueConstraint('<table>_<columns>_key', [...])`. Changing `unique` on a table that already exists is refused, as it is for a column: write that migration by hand.

## What it generates

| File | What |
|---|---|
| `src/modules/users/entities/user/index.ts` | The entity: `create`, `restore` and a getter per field. State is private. |
| `src/modules/users/entities/user/types.ts` | `UserProps` and `NewUserProps`, kept apart from the class. The entity re-exports them. |
| `tests/unit/modules/users/entities/user/index.test.ts` | Unit test of the entity. |
| `src/infra/kysely/types/users.ts` | `UsersTable extends BaseTable` and `UsersDatabase`: the tables of the module, rebuilt from its models. |
| `src/infra/kysely/types/index.ts` | `Database`, with every module's tables keyed by schema (`users.users`), rebuilt from all the models. |
| `migrations/<timestamp>_create_schema_users.ts`, `…_create_table_users.ts` | The first time: the schema of the module (once), then the table. |

## Edit it

- **A new optional field:** add it, `pnpm plan` shows an `update` and a `migrate`, `pnpm sync` writes it everywhere and adds an `update_table_users` migration. Then `pnpm typecheck` shows where hand-written code must handle the field. See the [tutorial](../tutorial.md#1-edit-a-manifest).
- **A new required field:** refused, because existing rows would break. Make it `required: false`, or write the migration by hand.
- **Removing a field, or changing its type or null:** removing needs `pnpm sync --allow-destructive`; the others are refused (write the migration by hand).

## Create one

1. Create `manifests/<module>/models/<name>.yaml`.
2. Create a [repository](repository.md) for it, or nothing can read or write it.
3. `pnpm validate`, `pnpm plan`, `pnpm sync`.

## Rules checked

Every field has a valid type (built-in, a custom field type or an existing enum). Every relationship points at a declared model. Every name in `unique` is a field or a relationship to one record, and none is repeated. A repository's `model` must exist.
