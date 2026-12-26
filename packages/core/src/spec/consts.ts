export const SPEC_VERSION = 'v1'

export const KINDS = ['model', 'enum', 'custom_field_type'] as const

export const NATIVE_TYPES = [
  'string',
  'integer',
  'boolean',
  'uuid',
  'date',
  'datetime',
] as const

/** The types a primary key may have. */
export const KEY_TYPES = ['integer', 'uuid', 'string'] as const

/** Field names that would break the generated class. */
export const RESERVED_FIELD_NAMES = ['constructor', 'props']

/** Model and enum names that would shadow what the generated code uses. */
export const RESERVED_TYPE_NAMES = ['Date', 'Omit', 'Partial', 'Pick']
