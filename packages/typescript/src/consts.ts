import type { Dependency, NativeType } from '@yaml-as-code/core'

/** What the generated code and its tests import. */
export const DEPENDENCIES: Dependency[] = [
  { name: 'zod', range: '^4', development: false },
  { name: 'neverthrow', range: '^8', development: false },
  { name: 'typescript', range: '^7', development: true },
  { name: 'vitest', range: '^5', development: true },
  { name: '@types/node', range: '^26', development: true },
]

export const DATABASE_DEPENDENCIES: Dependency[] = [
  { name: 'kysely', range: '^0.29', development: false },
  { name: 'pg', range: '^8', development: false },
  { name: '@types/pg', range: '^8', development: true },
]

/** The lockfile that tells which package manager a project uses. */
export const LOCKFILES = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
  ['package-lock.json', 'npm'],
] as const

export const PACKAGE_COMMANDS = {
  npm: { add: ['install'], development: '--save-dev', remove: 'uninstall' },
  pnpm: { add: ['add'], development: '-D', remove: 'remove' },
  yarn: { add: ['add'], development: '-D', remove: 'remove' },
  bun: { add: ['add'], development: '-d', remove: 'remove' },
}

export const SOURCE_FILE = /\.[cm]?[jt]sx?$/

/** Folders that hold no code of the project. */
export const SKIPPED_FOLDERS = ['node_modules', 'dist', 'build', 'coverage']

export const TYPES: Record<NativeType, { type: string; sample: string }> = {
  string: { type: 'string', sample: "'sample'" },
  integer: { type: 'number', sample: '1' },
  boolean: { type: 'boolean', sample: 'true' },
  uuid: { type: 'string', sample: "'00000000-0000-4000-8000-000000000000'" },
  date: { type: 'Date', sample: "new Date('2026-01-01')" },
  datetime: { type: 'Date', sample: "new Date('2026-01-01T12:00:00Z')" },
}

export const TEMPLATES = {
  module: [],
  model: ['model/entity', 'model/types', 'model/test'],
  enum: ['enum/enum'],
  custom_field_type: [],
  error: ['error/error', 'error/test'],
  dto: ['dto/dto', 'dto/schema'],
  repository: ['repository/port'],
  query: ['query/port'],
}

/** What is written only with a database. */
export const IMPLEMENTATION_TEMPLATES = {
  repository: ['repository/implementation', 'repository/mapper'],
  query: ['query/implementation'],
}

export const SHARED_TEMPLATES = {
  errors: 'shared/errors',
  pagination: 'shared/pagination',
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
