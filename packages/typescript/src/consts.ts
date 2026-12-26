import type { NativeType } from '@yaml-as-code/core'

export const TYPES: Record<NativeType, { type: string; sample: string }> = {
  string: { type: 'string', sample: "'sample'" },
  integer: { type: 'number', sample: '1' },
  boolean: { type: 'boolean', sample: 'true' },
  uuid: { type: 'string', sample: "'00000000-0000-4000-8000-000000000000'" },
  date: { type: 'Date', sample: "new Date('2026-01-01')" },
  datetime: { type: 'Date', sample: "new Date('2026-01-01T12:00:00Z')" },
}

export const TEMPLATES = {
  model: ['model/entity', 'model/types', 'model/test'],
  enum: ['enum/enum'],
  custom_field_type: [],
  error: ['error/error', 'error/test'],
}

export const DATABASE_TEMPLATES = {
  module: 'database/types/module',
  index: 'database/types/index',
  migration: 'database/migration',
}

/** The TypeScript type of a column, by its Postgres type without the size. */
export const COLUMN_TYPES: Record<string, string> = {
  serial: 'number',
  integer: 'number',
  boolean: 'boolean',
  uuid: 'string',
  varchar: 'string',
  date: 'Date',
  timestamptz: 'Date',
}

export const LINE_WIDTH = 80
