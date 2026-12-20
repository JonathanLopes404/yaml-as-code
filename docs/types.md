# Types

Every `type` you can write in a manifest, and where it is valid. `pnpm validate` refuses anything else.

## What a `type` can be

| Type | Example | Where |
|---|---|---|
| A **built-in type** | `string`, `email`, `integer` | everywhere |
| A [**custom field type**](kinds/custom-field-type.md) | `id`, `password`, `person_name` | everywhere |
| An [**enum**](kinds/enum.md), by its snake_case name | `user_role` | fields of a [model](kinds/model.md) and of a [DTO](kinds/dto.md), and the items of an array |
| `array` | `type: array` with `items.type` | fields of a [DTO](kinds/dto.md) only |

## Built-in types

| Type | TypeScript | Column | Schema (zod) | Sizes | `regex` | `min`, `max` | `default` |
|---|---|---|---|---|---|---|---|
| `string` | `string` | `varchar(n)` | `z.string()`, capped at 255 | yes | yes | no | a string |
| `text` | `string` | `text` | `z.string()` | yes | yes | no | a string |
| `email` | `string` | `varchar(n)` | `z.email()`, capped at 255 | yes | yes | no | a string |
| `integer` | `number` | `integer` | `z.int()` | no | no | yes | a number |
| `decimal` | `string` | `numeric(12, 2)` | `z.string().regex(/^\d+(\.\d{1,2})?$/)` | no | no | no | none |
| `boolean` | `boolean` | `boolean` | `z.boolean()` | no | no | no | `true` or `false` |
| `date` | `Date` | `date` | `z.coerce.date()` | no | no | no | none |
| `timestampz` | `Date` | `timestamptz` | `z.coerce.date()` | no | no | no | none |

- **Sizes** are `length` (exact), `min_length` and `max_length`. `length` and `max_length` cannot go together. Without a size, a `string` or `email` is 255 characters. A `text` column has no size.
- `decimal` is a string in the code, so no precision is lost (`'10.50'`). Its precision is fixed at `numeric(12, 2)`.
- `timestampz` is spelled like this on purpose.
- `required: false` makes the column nullable and the property `T | null`. In a DTO it also makes an absent value `null`.
- A rule that does not fit the type is an error: `sizes are for string, text and email`, `min and max are for integer`, `regex is for string, text and email`.

## Where each option is valid

| Option | Model field | DTO field | Custom field type |
|---|---|---|---|
| `name`, `description`, `type`, `required` | yes | yes | no `name`: it has its own |
| `length`, `min_length`, `max_length` | yes | yes | yes |
| `regex`, `min`, `max` | no | yes | yes |
| `default` | no | yes | no |
| `items`, `min_items`, `max_items` | no | yes, with `type: array` | no |

A model keeps only what the table and the entity need. The checks of a request (a pattern, a minimum) live in the DTO or in a custom field type, and a custom field type used in a model only gives it the column (its size).

## Custom field types

A built-in type with rules, written once ([custom field type](kinds/custom-field-type.md)). The example has:

| Type | Module | Is | Rules |
|---|---|---|---|
| `id` | `core` | `integer` | `min: 1` |
| `password` | `users` | `string` | 8 to 128 characters |
| `person_name` | `users` | `string` | 1 to 255 characters |

A field that uses one may repeat a rule, and what the field says wins.

## Arrays

`type: array`, only in a DTO field. `items.type` is a built-in type, a custom field type or an enum. `min_items` and `max_items` bound the list, and the only `default` is `[]`. An array of arrays is not supported. See [dto](kinds/dto.md#arrays).

## Where a type can be used outside fields

| Place | Accepts |
|---|---|
| Model and DTO fields | the table above |
| The `type` of a route param (`params: { userId: id }`) | a built-in type or a custom field type |
| An inline `input` or `output.success` of a [port](kinds/port.md) or [repository](kinds/repository.md) method | a built-in type, a custom field type, `void`, or a model for the `success` |
| `output.success` of a [use case](kinds/use-case.md) | `void`, `string`, `boolean` or a custom field type (`id`) |

## What does not exist, and why you can add it

This example has no `uuid`, `json`, `bytes`, `number`, `float` or `object` type, no value objects and no nested objects in a DTO. That is the size of the example, not a limit of the pattern: **you are free to create the types you need.** There are two ways, below.

## Add a type

- **No code:** a rule over an existing type is a [custom field type](kinds/custom-field-type.md) (an `integer` from 1 up, a `string` with a pattern). A set of values is an [enum](kinds/enum.md).
- **Extend the generator:** a type the built-ins cannot express (a `uuid`, say) is one more entry in `generator/src/kinds/fields.ts` (its TypeScript type, zod schema, column and test sample) and its name in `BUILTIN_TYPES` in `generator/src/manifests/graph.ts`.
