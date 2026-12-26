import path from 'node:path'
import type { Language } from '@yaml-as-code/core'
import { TEMPLATES } from './consts.ts'
import { Contexts } from './contexts.ts'
import { Imports } from './imports.ts'

export type { Import, Property } from './types.ts'

export const typescript: Language = {
  name: 'typescript',
  templatesDirectory: path.resolve(import.meta.dirname, '../templates'),
  templates: Object.values(TEMPLATES).flat(),
  helpers: { importLine: Imports.line },
  templatesFor: (resource) => TEMPLATES[resource.kind],
  context: (input) => Contexts.build(input),
}
