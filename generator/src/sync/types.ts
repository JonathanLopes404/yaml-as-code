import type { MigrationStep } from '../migrations/steps'
import type { State } from '../state/state'

export type FileAction =
  | 'create'
  | 'overwrite'
  | 'merge'
  | 'conflict'
  | 'unchanged'
  | 'delete'
  | 'keep-edited'

export interface FilePlan {
  path: string
  action: FileAction
  /** What the generator writes now; the base of the next merge. */
  generated?: string
  /** What goes to disk (the generated text, or the merge result). */
  text?: string
}

export type ResourceStatus =
  'create' | 'update' | 'merge' | 'conflict' | 'delete' | 'skip'

export interface ResourcePlan {
  key: string
  status: ResourceStatus
  files: FilePlan[]
  specHash: string
}

/** A config file that gets new text (the import aliases). */
export interface ConfigEdit {
  path: string
  content: string
}

export interface Plan {
  resources: ResourcePlan[]
  /** The import aliases that are missing. */
  aliases: ConfigEdit[]
  migrations: MigrationStep[]
  /** The state after the sync, without the names of the new migrations. */
  next: State
  hasChanges: boolean
}

export interface Options {
  /** Take over files the generator does not manage; delete edited files. */
  force?: boolean
  /** Allow migrations that drop a column or a table. */
  allowDestructive?: boolean
  /** Clock for the migration file names. */
  now?: () => Date
}

export class SyncError extends Error {}
