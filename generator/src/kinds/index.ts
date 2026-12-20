import type { Graph } from '../manifests/graph'
import { Aggregates } from './aggregates'
import { ControllerKind } from './controller'
import { ModelKind } from './model'
import { PortKind } from './port'
import { QueryKind } from './query'
import { RepositoryKind } from './repository'
import { SimpleKinds } from './simple'
import type { RenderInput, ResourceSpec } from './types'
import { UseCaseKind } from './use-case'

type Renderer = (input: RenderInput) => ResourceSpec['files']

const RENDERERS: Record<string, Renderer> = {
  enum: SimpleKinds.enum,
  error: SimpleKinds.error,
  dto: SimpleKinds.dto,
  model: ModelKind.render,
  repository: RepositoryKind.render,
  port: PortKind.render,
  query: QueryKind.render,
  use_case: UseCaseKind.render,
  controller: ControllerKind.render,
}

export class Kinds {
  /** Every file the manifests ask for, grouped by resource. */
  static specs(graph: Graph): ResourceSpec[] {
    const own = graph.resources.map((resource) => ({
      key: resource.key,
      files: RENDERERS[resource.manifest.kind]?.({ resource, graph }) ?? [],
    }))

    return [...own, ...Aggregates.render(graph)]
  }
}
