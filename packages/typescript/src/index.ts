import path from 'node:path'
import type { Language } from '@yaml-as-code/core'
import {
  DATABASE_TEMPLATES,
  IMPLEMENTATION_TEMPLATES,
  SHARED_TEMPLATES,
  TEMPLATES,
} from './consts.ts'
import { Contexts } from './contexts.ts'
import { DatabaseContexts } from './database.ts'
import { Imports } from './imports.ts'
import { Literals } from './literals.ts'
import { Packages } from './packages.ts'

export type { Import, Property } from './types.ts'

export const typescript: Language = {
  name: 'typescript',
  aliases: ['ts'],
  packages: Packages.tool,
  templatesDirectory: path.resolve(import.meta.dirname, '../templates'),
  templates: [
    ...Object.values(TEMPLATES).flat(),
    ...Object.values(IMPLEMENTATION_TEMPLATES).flat(),
    ...Object.values(SHARED_TEMPLATES),
    ...Object.values(DATABASE_TEMPLATES),
  ],
  helpers: { importLine: Imports.line, quote: Literals.of },
  templatesFor: (resource, { database }) => [
    ...TEMPLATES[resource.kind],
    ...(database &&
    (resource.kind === 'repository' || resource.kind === 'query')
      ? IMPLEMENTATION_TEMPLATES[resource.kind]
      : []),
  ],
  shared: ({ graph, database }) => [
    ...(database && graph.resources.some((item) => item.kind === 'repository')
      ? [SHARED_TEMPLATES.errors]
      : []),
    ...(graph.resources.some(
      ({ manifest }) => manifest.kind === 'query' && manifest.output.paginated,
    )
      ? [SHARED_TEMPLATES.pagination]
      : []),
  ],
  context: (input) => Contexts.build(input),
  database: {
    ...DATABASE_TEMPLATES,
    context: (input) => DatabaseContexts.build(input),
  },
}
