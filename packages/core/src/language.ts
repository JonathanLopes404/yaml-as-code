import type { Migration, Snapshot } from './database/types.ts'
import type { Graph } from './manifests/graph.ts'
import type { Resource } from './manifests/types.ts'

export interface ContextInput {
  template: string
  resource: Resource
  graph: Graph
  /** Where a template of a resource is written, relative to the project. */
  pathOf: (template: string, resource: Resource) => string
}

export interface DatabaseInput {
  template: string
  graph: Graph
  snapshot: Snapshot
  /** The module of a `module` template. */
  module?: string
  migration?: Migration
  pathOf: (template: string, resource: Resource) => string
  /** Where the `module` template of a module is written. */
  pathOfModule: (module: string) => string
  /** Where the `index` template is written. */
  pathOfIndex: string
}

/** The templates of the database layer. */
export interface DatabaseTemplates {
  /** The types of one module. */
  module: string
  /** What joins the modules. */
  index: string
  /** Written once for each change of the database. */
  migration: string
  context: (input: DatabaseInput) => Record<string, unknown>
}

/** What a language adds to the core: templates and the data they get. */
export interface Language {
  name: string
  /** The folder with the default templates, `<kind>/<name>.hbs`. */
  templatesDirectory: string
  /** Every template, such as `model/entity`. */
  templates: string[]
  helpers: Record<string, (value: never) => string>
  /** The templates a resource is rendered with. */
  templatesFor: (resource: Resource) => string[]
  context: (input: ContextInput) => Record<string, unknown>
  database: DatabaseTemplates
}
