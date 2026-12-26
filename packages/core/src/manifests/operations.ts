import { NATIVE_TYPES } from '../spec/consts.ts'
import type { Input, Kind, Query, Repository } from '../spec/types.ts'
import type { Graph } from './graph.ts'
import type { Resource } from './types.ts'

const RETURNED: Kind[] = ['model', 'dto', 'enum', 'custom_field_type']

/** Repositories and queries: what their methods take and give back. */
export class OperationChecks {
  static repository(
    graph: Graph,
    resource: Resource,
    repository: Repository,
  ): void {
    graph.resolve(resource, ['model'], repository.model, ['model'])
    graph.unique(
      resource,
      repository.methods.map((method, index) => [
        method.name,
        ['methods', index, 'name'],
      ]),
      'method',
    )

    repository.methods.forEach((method, index) => {
      const path = ['methods', index]
      OperationChecks.input(graph, resource, [...path, 'input'], method.input)
      OperationChecks.output(
        graph,
        resource,
        [...path, 'output'],
        method.output,
      )
    })
  }

  static query(graph: Graph, resource: Resource, query: Query): void {
    const { output } = query
    OperationChecks.input(graph, resource, ['input'], query.input)
    OperationChecks.output(graph, resource, ['output'], output)

    if (output.paginated && (Array.isArray(output.type) || output.nullable)) {
      graph.report(
        resource,
        ['output', 'paginated'],
        'a page is already a list: write `type` without [], and no `nullable`',
      )
    }

    if (output.paginated && output.type === 'void') {
      graph.report(resource, ['output', 'paginated'], 'void has no pages')
    }
  }

  private static input(
    graph: Graph,
    resource: Resource,
    path: PropertyKey[],
    input: Input | undefined,
  ): void {
    if (input === undefined) {
      return
    }

    if (typeof input === 'string') {
      graph.resolve(resource, path, input, ['dto', 'model'])

      return
    }

    graph.unique(
      resource,
      input.map((item, index) => [item.name, [...path, index, 'name']]),
      'parameter',
    )

    input.forEach((item, index) => {
      const type = [item.type].flat()[0] as string
      const at = [...path, index, 'type']

      if (type === 'void') {
        graph.report(resource, at, 'a parameter cannot be void')
      } else if (!OperationChecks.isNative(type)) {
        graph.resolve(resource, at, type, RETURNED)
      }
    })
  }

  private static output(
    graph: Graph,
    resource: Resource,
    path: PropertyKey[],
    output: Query['output'] | Repository['methods'][number]['output'],
  ): void {
    const list = Array.isArray(output.type)
    const type = [output.type].flat()[0] as string

    if (type === 'void') {
      if (list || output.nullable) {
        graph.report(resource, path, 'void is neither a list nor nullable')
      }
    } else if (!OperationChecks.isNative(type)) {
      graph.resolve(resource, [...path, 'type'], type, RETURNED)
    }

    if (list && output.nullable) {
      graph.report(resource, path, 'a list is empty, not nullable')
    }

    output.errors.forEach((error, index) => {
      graph.resolve(resource, [...path, 'errors', index], error, ['error'])
    })
  }

  private static isNative(type: string): boolean {
    return (NATIVE_TYPES as readonly string[]).includes(type)
  }
}
