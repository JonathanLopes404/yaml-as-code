import path from 'node:path'
import type { Language } from '@yaml-as-code/core'
import { DATABASE_TEMPLATES, TEMPLATES } from './consts.ts'
import { Contexts } from './contexts.ts'
import { DatabaseContexts } from './database.ts'
import { Imports } from './imports.ts'
import { Literals } from './literals.ts'

export type { Import, Property } from './types.ts'

export const typescript: Language = {
  name: 'typescript',
  templatesDirectory: path.resolve(import.meta.dirname, '../templates'),
  templates: [
    ...Object.values(TEMPLATES).flat(),
    ...Object.values(DATABASE_TEMPLATES),
  ],
  helpers: { importLine: Imports.line, quote: Literals.of },
  templatesFor: (resource) => TEMPLATES[resource.kind],
  context: (input) => Contexts.build(input),
  database: {
    ...DATABASE_TEMPLATES,
    context: (input) => DatabaseContexts.build(input),
  },
}
