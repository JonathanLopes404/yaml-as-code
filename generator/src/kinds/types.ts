import type { Graph } from '../manifests/graph'
import type { Resource } from '../manifests/types'

/** One file to generate: where, from which template, with which data. */
export interface FileSpec {
  path: string
  /** Template under `generator/templates`, e.g. `enum/enum.ts.hbs`. */
  template: string
  context: Record<string, unknown>
}

/** What a resource generates; the state file tracks it by `key`. */
export interface ResourceSpec {
  key: string
  files: FileSpec[]
}

export interface RenderInput {
  resource: Resource
  graph: Graph
}
