import { ImportSet } from './imports'
import { Layout } from './layout'
import { MethodViews } from './methods'
import type { FileSpec, RenderInput } from './types'

export class PortKind {
  static render({ resource, graph }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'port') {
      return []
    }

    const imports = new ImportSet().type('neverthrow', 'ResultAsync')
    const methods = MethodViews.build(manifest.methods, graph, imports)

    return [
      {
        path: Layout.port(manifest.module, manifest.name),
        template: 'port/port.ts.hbs',
        context: {
          name: manifest.name,
          description: manifest.description,
          methods,
          imports: imports.render(),
        },
      },
    ]
  }
}
