import { z } from 'zod'
import {
  KINDS,
  NATIVE_TYPES,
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
  ...rules,
})

const relationship = z.strictObject({
  name: memberName,
  description,
  type: z.literal('belongs_to'),
  model: z.string().min(1),
  required: z.boolean().default(true),
})

const base = { module: moduleName, description }

export const manifestSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('model'),
    name: typeName,
    ...base,
    fields: z.array(field).min(1),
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
