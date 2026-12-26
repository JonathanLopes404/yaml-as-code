import type { Migration, Snapshot } from './database/types.ts'
import type { Graph } from './manifests/graph.ts'
import type { Resource } from './manifests/types.ts'

export interface ContextInput {
  template: string
  resource: Resource
  graph: Graph
  /** Where a template of a resource is written, relative to the project. */
  pathOf: (template: string, resource: Resource) => string
  /** Where a template that belongs to no resource is written. */
  pathOfShared: (template: string) => string
  /** Only when the project has a database. */
  snapshot?: Snapshot
}

/** What decides which templates are used. */
export interface Scope {
  graph: Graph
  /** Without a database, nothing that talks to it is written. */
  database: boolean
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
  /** Shorter names that `init` also takes, such as `ts`. */
  aliases: string[]
  /** How the packages of a project are read and changed. */
  packages: PackageTool
  /** The folder with the default templates, `<kind>/<name>.hbs`. */
  templatesDirectory: string
  /** Every template, such as `model/entity`. */
  templates: string[]
  helpers: Record<string, (value: never) => string>
  /** The templates a resource is rendered with. */
  templatesFor: (resource: Resource, scope: Scope) => string[]
  /** The templates written once, for what several resources use. */
  shared: (scope: Scope) => string[]
  context: (input: ContextInput) => Record<string, unknown>
  database: DatabaseTemplates
}

export interface Dependency {
  name: string
  /** The versions the generated code works with, such as `^4`. */
  range: string
  /** Only needed to build or test the project. */
  development: boolean
}

export interface PackageTool {
  /** What the generated code and its tests need. */
  wanted: (settings: { database?: 'postgres' }) => Dependency[]
  /** The names of what the project already depends on. */
  installed: (root: string) => Promise<string[]>
  /**
   * The files of the project that import a package. `changes` holds what a
   * sync is about to write (`undefined`: delete), so a plan sees the result.
   */
  importers: (
    root: string,
    name: string,
    changes: Map<string, string | undefined>,
  ) => Promise<string[]>
  /** The commands that add and remove, as argument lists. */
  commands: (
    root: string,
    install: Dependency[],
    remove: string[],
  ) => Promise<string[][]>
}
