import type { NativeType } from '../spec/types.ts'
import type { UnitKind } from './types.ts'

export const DEFAULT_LENGTH = 255

/** Postgres types; a `string` is a `varchar` of the field's length. */
export const SQL_TYPES: Record<Exclude<NativeType, 'string'>, string> = {
  integer: 'integer',
  boolean: 'boolean',
  uuid: 'uuid',
  date: 'date',
  datetime: 'timestamptz',
}

/** The order of the steps in a file: what others depend on comes first. */
export const PHASES = [
  'createSchema',
  'createEnum',
  'addEnumValue',
  'dropConstraint',
  'createTable',
  'addColumn',
  'setDefault',
  'addForeignKey',
  'addUnique',
  'dropColumn',
  'dropTable',
  'dropEnum',
] as const

/** How the name of a migration file starts. */
export const FILE_PREFIXES: Record<UnitKind, string> = {
  schema: 'create_schema',
  createType: 'create_type',
  addValues: 'add_values',
  createTable: 'create_table',
  updateTable: 'update_table',
  foreignKeys: 'add_foreign_keys',
  dropForeignKeys: 'drop_foreign_keys',
  dropTable: 'drop_table',
  dropType: 'drop_type',
}
