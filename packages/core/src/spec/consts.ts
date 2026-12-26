export const SPEC_VERSION = 'v1'

export const KINDS = [
  'module',
  'model',
  'enum',
  'custom_field_type',
  'error',
  'dto',
  'repository',
  'query',
] as const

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

/** Field names that `Error` already has. */
export const RESERVED_ERROR_FIELD_NAMES = ['cause', 'message', 'name', 'stack']

/** What a DTO field may be besides a native, a custom or an enum type. */
export const COLLECTION_TYPES = ['array', 'set'] as const

/** The methods every repository has. */
export const BASE_METHODS = [
  'findById',
  'exists',
  'findAll',
  'stream',
  'save',
  'delete',
]

/** Method names that would break the generated class. */
export const RESERVED_METHOD_NAMES = [
  ...BASE_METHODS,
  'constructor',
  'database',
  'saveError',
]

/** Model, enum and error names that would shadow what the generated code uses. */
export const RESERVED_TYPE_NAMES = [
  'Array',
  'Date',
  'Error',
  'Omit',
  'Partial',
  'Pick',
  'Promise',
  'Set',
]
