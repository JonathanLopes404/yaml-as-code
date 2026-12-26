import type { Operation, Snapshot } from '../database/types.ts'
import type { Dependency } from '../language.ts'
import type { Graph } from '../manifests/graph.ts'
import type { TemplateSet } from '../templates/set.ts'

export type FileAction =
  | 'create'
  | 'update'
  | 'move'
  | 'merge'
  | 'conflict'
  | 'unchanged'
  | 'delete'
  | 'keep'

export interface FilePlan {
  /** The template that writes it, such as `model/entity`. */
  template: string
  path: string
  action: FileAction
  /** A path to delete: the old place of a moved file. */
  from?: string
  /** What the generator writes now; the base of the next merge. */
  generated?: string
  /** What goes to disk: the generated text, or the merge result. */
  text?: string
}

export type ResourceStatus =
  'create' | 'update' | 'move' | 'merge' | 'conflict' | 'delete' | 'skip'

export interface ResourcePlan {
  id: string
  status: ResourceStatus
  files: FilePlan[]
}

export interface State {
  version: 1
  /** For each resource id, the path each template wrote. */
  resources: Record<string, Record<string, string>>
  /** Files that still hold conflict markers. */
  conflicts: string[]
  /** The database as of the last sync. */
  database?: Snapshot
  /** The packages yac installed: the only ones it may remove. */
  dependencies?: string[]
}

export interface DependencyPlan {
  install: Dependency[]
  remove: string[]
  /** No longer needed, but the project still imports them. */
  keep: { name: string; files: string[] }[]
}

export interface MigrationPlan {
  operations: Operation[]
  /** Absent with `--no-migration`. */
  file?: { path: string; text: string }
}

/** What the sync does to the database. */
export interface DatabasePlan {
  /** In the order they run. */
  migrations: MigrationPlan[]
  /** Why `sync` would not run. */
  blocked: string[]
}

export interface Plan {
  database?: DatabasePlan
  dependencies: DependencyPlan
  resources: ResourcePlan[]
  /** The state after the sync. */
  next: State
  hasChanges: boolean
}

/** One file the manifests ask for. */
export interface Output {
  id: string
  template: string
  path: string
  text: string
}

export interface Options {
  /** Take over files yac does not manage; delete edited files. */
  force?: boolean
  /** Write migrations that drop tables, columns or types. */
  allowDestructive?: boolean
  /** `false` records the new shape of the database without a migration. */
  migration?: boolean
}

export interface Rendered {
  outputs: Output[]
  graph: Graph
  templates: TemplateSet
  /** Only when the project has a database. */
  snapshot?: Snapshot
}
