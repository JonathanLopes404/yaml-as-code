import type { Graph } from '../manifests/graph'
import type { ManifestOf } from '../manifests/types'
import { FieldMapper } from './fields'
import { ImportSet } from './imports'
import { Layout } from './layout'
import { MethodViews } from './methods'
import type { FileSpec, RenderInput } from './types'

type Query = ManifestOf<'query'>

/** The read side: a port, and the Kysely class that reads for it. */
export class QueryKind {
  /** `PaginatedData<UserSummaryDTO>`, or the item alone. */
  static successType(query: Query): string {
    return query.output.paginated
      ? `PaginatedData<${query.output.success}>`
      : query.output.success
  }

  /** The empty first page, as TypeScript source. */
  static readonly PAGE = {
    data: '[]',
    pagination: '{ currentPage: 1, pageSize: 20, hasNextPage: false }',
  }

  /** A value of the success type, for the generated tests. */
  static sample(query: Query): string {
    return query.output.paginated
      ? `{ data: ${QueryKind.PAGE.data}, pagination: ${QueryKind.PAGE.pagination} }`
      : `{} as ${query.output.success}`
  }

  /** The type imports of the output: `[from, name]` pairs. */
  static outputImports(query: Query, graph: Graph): [string, string][] {
    const dto = graph.find('dto', query.output.success)
    const model = graph.find('model', query.output.success)
    const file = dto
      ? Layout.dto(dto.module, dto.name)
      : model && Layout.entity(model.module, model.name)

    return [
      ...(file
        ? [[Layout.spec(file), query.output.success] as [string, string]]
        : []),
      ...(query.output.paginated
        ? [['@core/types/pagination', 'PaginatedData'] as [string, string]]
        : []),
    ]
  }

  private static signature(query: Query, graph: Graph, imports: ImportSet) {
    const { input, output } = query
    let params = ''

    if (typeof input === 'string') {
      const dto = graph.require('dto', input)
      imports.type(Layout.spec(Layout.dto(dto.module, dto.name)), dto.name)
      params = `input: ${input}`
    } else if (input) {
      params = `input: ${new FieldMapper(graph).tsType(input.type)}`
    }

    for (const [from, name] of QueryKind.outputImports(query, graph)) {
      imports.type(from, name)
    }

    for (const name of output.errors) {
      const error = graph.require('error', name)
      imports.type(Layout.spec(Layout.error(error.module, name)), name)
    }

    const result = {
      success: QueryKind.successType(query),
      error: [...output.errors, 'Error'].join(' | '),
    }

    return {
      declaration: MethodViews.signature('execute', params, result, ''),
      definition: MethodViews.signature('execute', params, result, ' {'),
    }
  }

  static render({ resource, graph }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'query') {
      return []
    }

    const portImports = new ImportSet().type('neverthrow', 'ResultAsync')
    const port = QueryKind.signature(manifest, graph, portImports)
    const classImports = new ImportSet()
      .type('kysely', 'Kysely')
      .value('neverthrow', 'errAsync')
      .type('neverthrow', 'ResultAsync')
      .value('tsyringe', 'inject', 'injectable')
      .value('@/infra/kysely/database', 'DatabaseToken')
      .type('@/infra/kysely/types', 'Database')
      .type(
        Layout.spec(Layout.query(manifest.module, manifest.name)),
        manifest.name,
      )

    const impl = QueryKind.signature(manifest, graph, classImports)
    const context = { name: manifest.name, description: manifest.description }

    return [
      {
        path: Layout.query(manifest.module, manifest.name),
        template: 'query/port.ts.hbs',
        context: { ...context, ...port, imports: portImports.render() },
      },
      {
        path: Layout.kyselyQuery(manifest.module, manifest.name),
        template: 'query/impl.ts.hbs',
        context: {
          ...context,
          definition: impl.definition,
          imports: classImports.render(),
        },
      },
    ]
  }
}
