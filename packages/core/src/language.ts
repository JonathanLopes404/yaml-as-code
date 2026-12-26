import type { Graph } from './manifests/graph.ts'
import type { Resource } from './manifests/types.ts'

export interface ContextInput {
  template: string
  resource: Resource
  graph: Graph
  /** Where a template of a resource is written, relative to the project. */
  pathOf: (template: string, resource: Resource) => string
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
}
