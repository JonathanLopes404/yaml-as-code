import { z } from 'zod'
import {
  KINDS,
  NATIVE_TYPES,
  RESERVED_ERROR_FIELD_NAMES,
  RESERVED_FIELD_NAMES,
  RESERVED_TYPE_NAMES,
} from './consts.ts'

const description = z.string().min(1)

const typeName = z
  .string()
  .regex(/^[A-Z][A-Za-z0-9]*$/, 'must be PascalCase')
  .refine((name) => !RESERVED_TYPE_NAMES.includes(name), 'is a reserved name')

const memberName = z
  .string()
  .regex(/^[a-z][A-Za-z0-9]*$/, 'must be camelCase')
  .refine((name) => !RESERVED_FIELD_NAMES.includes(name), 'is a reserved name')

const moduleName = z
  .string()
  .regex(
    /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/,
    'must be a module in lowercase, with dots for a submodule (`fiscal.nfe`)',
  )
  .refine(
    (path) =>
      !path
        .split('.')
        .some((part) => (KINDS as readonly string[]).includes(part)),
    'cannot use the name of a kind',
  )

const size = z.number().int().positive()

/** Limits on a value. They are checked, and no code uses them yet. */
const rules = {
  length: size.optional(),
  min_length: size.optional(),
  max_length: size.optional(),
  regex: z.string().min(1).optional(),
  min: z.number().int().optional(),
  max: z.number().int().optional(),
}

const field = z.strictObject({
  name: memberName,
  description,
  /** A native type, a `custom_field_type` or an `enum`. */
  type: z.string().min(1),
  required: z.boolean().default(true),
  primary_key: z.boolean().default(false),
  /** A value, the name of an enum value, or `now` for a date. */
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  ...rules,
})

const reference = z.string().min(1)

/** What an error carries: a `readonly` property of its class. */
const errorField = z.strictObject({
  name: memberName.refine(
    (name) => !RESERVED_ERROR_FIELD_NAMES.includes(name),
    'is already a property of `Error`',
  ),
  description,
  /** A native type, a `custom_field_type` or an `enum`. */
  type: z.string().min(1),
  required: z.boolean().default(true),
  ...rules,
})

const relationship = z
  .strictObject({
    name: memberName,
    description,
    /** Both add a column; `has` with a list is many to many. */
    type: z.enum(['belongs_to', 'has']),
    model: z.union([reference, z.tuple([reference])], {
      error: 'must be a model, or [Model] for many to many',
    }),
    required: z.boolean().optional(),
  })
  .refine((item) => item.type === 'has' || !Array.isArray(item.model), {
    error: 'only `has` takes a list',
    path: ['model'],
  })
  .refine((item) => item.required === undefined || !Array.isArray(item.model), {
    error: 'does not apply to many to many',
    path: ['required'],
  })

const tableName = z
  .string()
  .regex(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/, 'must be snake_case')

const base = { module: moduleName, description }

export const manifestSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('model'),
    name: typeName,
    ...base,
    /** A model whose fields, relationships and `unique` this one also has. */
    extends: reference.optional(),
    fields: z.array(field).default([]),
    /** The default is the plural of the name. */
    table: tableName.optional(),
    unique: z
      .array(
        z.strictObject({
          /** A name, or a list of names that are unique together. */
          fields: z.union([reference, z.array(reference).min(1)], {
            error: 'must be a name or a list of names',
          }),
          /** The error that a repeated value stands for. */
          error: reference.optional(),
        }),
      )
      .default([]),
    relationships: z.array(relationship).default([]),
  }),
  z.strictObject({
    kind: z.literal('enum'),
    name: typeName,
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
  z.strictObject({
    kind: z.literal('error'),
    name: typeName,
    ...base,
    fields: z.array(errorField).default([]),
  }),
  z.strictObject({
    kind: z.literal('custom_field_type'),
    name: z
      .string()
      .regex(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/, 'must be snake_case')
      .refine(
        (name) => !(NATIVE_TYPES as readonly string[]).includes(name),
        'is the name of a native type',
      ),
    ...base,
    type: z.enum(NATIVE_TYPES),
    ...rules,
  }),
])
