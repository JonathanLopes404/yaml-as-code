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
}

export interface Plan {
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
}
