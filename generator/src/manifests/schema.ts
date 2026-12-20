import { z } from 'zod'

const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/, 'must be a name')
const description = z.string().min(1)

const size = z.number().int().positive()

/** A field of a model: what the table and the entity need. */
export const field = z.strictObject({
  name: identifier,
  description,
  /** A built-in type, a `custom_field_type`, or the snake_case name of an `enum`. */
  type: z.string().min(1),
  required: z.boolean().default(true),
  /** Exact size of a text. */
  length: size.optional(),
  max_length: size.optional(),
  min_length: size.optional(),
})

/** A field of a DTO: the model rules plus what only a request needs. */
export const dtoField = z.strictObject({
  ...field.shape,
  regex: z.string().min(1).optional(),
  min: z.number().int().optional(),
  max: z.number().int().optional(),
  /** An array may only default to `[]`. */
  default: z
    .union([z.string(), z.number(), z.boolean(), z.tuple([])])
    .optional(),
  /** For `type: array`: the type of each item. */
  items: z.strictObject({ type: z.string().min(1) }).optional(),
  min_items: z.number().int().min(0).optional(),
  max_items: size.optional(),
})

const output = z.union([
  z.literal('void'),
  z.strictObject({
    /** `id`, a built-in type or the name of a model. */
    success: z.string().min(1),
    nullable: z.boolean().default(false),
    errors: z.array(identifier).default([]),
  }),
])

/** A method of a repository or a port, declared like a use case. */
const method = z.strictObject({
  name: identifier,
  description,
  /** The name of a DTO, or `{ type: email }` for a built-in type. */
  input: z
    .union([identifier, z.strictObject({ type: z.string().min(1) })])
    .optional(),
  output,
})

/**
 * A method of a port that runs a callback and answers what the callback
 * answers, such as `Transaction.execute`: `execute<T, E>(callback)`.
 */
const callbackMethod = z.strictObject({
  name: identifier,
  description,
  input: z.strictObject({ type: z.literal('callback') }),
  output: z.literal('callback_result'),
  /** Errors the port itself may add to the ones of the callback. */
  errors: z.array(identifier).default([]),
})

/**
 * A link to another model. `model: User` is one record: a foreign key on this
 * table. `model: [User]` is many on both sides: a join table of its own.
 */
const relationship = z
  .strictObject({
    /** For one record the column is `<name>_id`; for a list it names the set. */
    name: identifier,
    /** Both read the same; they only differ in how they sound. */
    type: z.enum(['belongs_to', 'has']),
    model: z.union([
      identifier,
      z.tuple([identifier], {
        error: 'a list takes exactly one model, e.g. `[Tag]`',
      }),
    ]),
    /** One record only: `false` makes the foreign key nullable. */
    required: z.boolean().optional(),
    /** `false` keeps the column but not the database foreign key. */
    strict: z.boolean().default(true),
    /** A list only: the name of the join model; `<Model><Name>` by default. */
    through: identifier.optional(),
  })
  .superRefine((item, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
    const many = Array.isArray(item.model)

    if (many && item.required !== undefined) {
      issue('`required` is not valid with a list of models')
    }

    if (!many && item.through !== undefined) {
      issue('`through` is only valid with a list of models')
    }
  })

const base = { name: identifier, module: identifier, description }

export const manifestSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('enum'),
    ...base,
    values: z
      .array(
        z.strictObject({
          name: z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'must be UPPER_CASE'),
          value: z.string().min(1),
          description: description.optional(),
        }),
      )
      .min(1),
  }),
  z.strictObject({ kind: z.literal('error'), ...base }),
  z
    .strictObject({
      kind: z.literal('dto'),
      ...base,
      /** One DTO or several: their fields are inherited. */
      extends: z.union([identifier, z.array(identifier).min(1)]).optional(),
      /** Inherited fields to drop: `field`, or `Base.field` with several bases. */
      omit: z.array(z.string().min(1)).min(1).optional(),
      fields: z.array(dtoField).default([]),
    })
    .superRefine((dto, ctx) => {
      if (!dto.extends && dto.fields.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'a dto needs fields or extends',
        })
      }

      if (dto.omit && !dto.extends) {
        ctx.addIssue({ code: 'custom', message: '`omit` needs `extends`' })
      }
    }),
  z.strictObject({
    kind: z.literal('custom_field_type'),
    ...base,
    name: z.string().regex(/^[a-z][a-z0-9_]*$/, 'must be snake_case'),
    /** The built-in type the rules apply to. */
    type: z.string().min(1),
    length: size.optional(),
    max_length: size.optional(),
    min_length: size.optional(),
    regex: z.string().min(1).optional(),
    min: z.number().int().optional(),
    max: z.number().int().optional(),
  }),
  z.strictObject({
    kind: z.literal('model'),
    ...base,
    /** `false`: no `id`, `created_at`, `updated_at` and no entity. */
    base: z.boolean().default(true),
    /**
     * A field, or a relationship to one record, whose value is unique; a list
     * is one composite constraint. The object form names the error `save`
     * returns when the database refuses a duplicate.
     */
    unique: z
      .union([
        identifier,
        z.array(identifier).min(1),
        z.strictObject({
          fields: z.union([identifier, z.array(identifier).min(1)]),
          error: identifier,
        }),
      ])
      .optional(),
    fields: z.array(field).default([]),
    relationships: z.array(relationship).default([]),
  }),
  z.strictObject({
    kind: z.literal('repository'),
    ...base,
    model: identifier,
    methods: z.array(method).default([]),
  }),
  z.strictObject({
    kind: z.literal('port'),
    ...base,
    methods: z.array(z.union([callbackMethod, method])).min(1),
  }),
  z.strictObject({
    kind: z.literal('use_case'),
    ...base,
    input: identifier,
    output: z.strictObject({
      /** `id`, `void`, `string`, `boolean` or the name of a model. */
      success: z.string().min(1),
      errors: z.array(identifier).default([]),
    }),
    dependencies: z.array(identifier).default([]),
  }),
  z.strictObject({
    kind: z.literal('query'),
    ...base,
    /** The name of a DTO, or `{ type: integer }` for a built-in type. */
    input: z
      .union([identifier, z.strictObject({ type: z.string().min(1) })])
      .optional(),
    output: z.strictObject({
      /** The name of a DTO or a model: one item, or the items of a page. */
      success: identifier,
      /** A page: the answer is `PaginatedData<success>`. */
      paginated: z.boolean().default(false),
      errors: z.array(identifier).default([]),
    }),
  }),
  z.strictObject({
    kind: z.literal('controller'),
    ...base,
    api_version: z.string().regex(/^v\d+$/),
    methods: z
      .array(
        z.strictObject({
          name: identifier,
          description,
          method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
          route: z.string().startsWith('/'),
          /** What the request carries, each one validated by zod. */
          schema: z
            .strictObject({
              body: identifier.optional(),
              query: identifier.optional(),
              /** Route params: each name to a built-in type. */
              params: z.record(identifier, z.string().min(1)).optional(),
            })
            .default({}),
          /** A use case, a query, or `custom`: the method is written by hand. */
          handler: identifier,
          responses: z.record(
            z.string().regex(/^[1-5]\d\d$/),
            z.strictObject({
              description,
              errors: z.array(identifier).default([]),
            }),
          ),
        }),
      )
      .min(1),
  }),
])
