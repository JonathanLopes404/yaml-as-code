import type { Graph } from './graph.ts'
import type { Resource } from './types.ts'

export class ModuleChecks {
  /** Every module in use is declared by a manifest, parents included. */
  static check(graph: Graph): void {
    const reported = new Set<string>()

    for (const resource of graph.resources) {
      const { manifest } = resource
      const [path, property] =
        manifest.kind === 'module'
          ? [manifest.parent, 'parent']
          : [resource.module, 'module']

      if (!path) {
        continue
      }

      const id = `module.${path}`

      if (graph.get(id)) {
        graph.use(resource, id)
      } else if (!graph.isBroken(id) && !reported.has(id)) {
        reported.add(id)
        ModuleChecks.report(graph, resource, property, path)
      }
    }
  }

  private static report(
    graph: Graph,
    resource: Resource,
    property: string,
    path: string,
  ): void {
    const parts = path.split('.')
    const name = parts.pop()
    const parent = parts.length > 0 ? ` and \`parent: ${parts.join('.')}\`` : ''

    graph.report(
      resource,
      [property],
      `module \`${path}\` is not declared: write a manifest with \`kind: module\`, \`name: ${name}\`${parent}`,
    )
  }
}
