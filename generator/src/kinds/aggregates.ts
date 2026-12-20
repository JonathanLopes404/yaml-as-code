import type { Graph } from '../manifests/graph'
import { Naming } from '../naming'
import { ControllerKind } from './controller'
import { FieldMapper } from './fields'
import { ImportSet } from './imports'
import { Layout } from './layout'
import type { FileSpec, ResourceSpec } from './types'

/** Files built from the whole graph: no single manifest owns them. */
export class Aggregates {
  static render(graph: Graph): ResourceSpec[] {
    const modules = [
      ...new Set(graph.all('model').map((model) => model.module)),
    ].sort()

    return [
      ...modules.map((module) => ({
        key: `aggregate/${module}/kysely-types`,
        files: [Aggregates.kyselyTypes(graph, module)],
      })),
      {
        key: 'aggregate/-/kysely-types-index',
        files: [Aggregates.kyselyIndex(modules)],
      },
      ...Aggregates.containers(graph),
    ]
  }

  /** `types/<module>.ts`: the tables of one module, as Kysely sees them. */
  private static kyselyTypes(graph: Graph, module: string): FileSpec {
    const mapper = new FieldMapper(graph)
    const imports = new ImportSet().type(
      '@/infra/kysely/types/base',
      'BaseTable',
    )

    const tables = graph
      .all('model')
      .filter((model) => model.module === module)
      .sort((first, second) => first.name.localeCompare(second.name))
      .map((model) => {
        const fields = mapper.model(model)

        for (const field of fields) {
          if (field.enumRef) {
            imports.type(field.enumRef.spec, field.enumRef.name)
          }
        }

        const table = Naming.table(model.name)

        return {
          key: Naming.camel(table),
          type: `${Naming.pascal(table)}Table`,
          base: model.base,
          fields,
        }
      })

    return {
      path: Layout.kyselyTypes(module),
      template: 'aggregates/kysely-types.ts.hbs',
      context: {
        databaseName: `${Naming.pascal(module)}Database`,
        tables,
        imports: imports.render(),
      },
    }
  }

  /** `types/index.ts`: every module's tables, keyed `schema.table`. */
  private static kyselyIndex(modules: string[]): FileSpec {
    const imports = new ImportSet()

    for (const module of modules) {
      imports.type(`./${module}`, `${Naming.pascal(module)}Database`)
    }

    const qualified = modules.map(
      (module) => `Qualified<'${module}', ${Naming.pascal(module)}Database>`,
    )

    return {
      path: Layout.kyselyTypesIndex,
      template: 'aggregates/kysely-types-index.ts.hbs',
      context: {
        imports: imports.render(),
        database: qualified.join(' &\n  '),
      },
    }
  }

  /**
   * `container/index.ts` imports one folder per module. Each folder binds, in
   * its own files, the adapters (written by hand), the repositories, the
   * queries and the presenters of that module.
   */
  private static containers(graph: Graph): ResourceSpec[] {
    const modules = [
      ...new Set(
        (['port', 'repository', 'query', 'controller'] as const).flatMap(
          (kind) => graph.all(kind).map((resource) => resource.module),
        ),
      ),
    ].sort()

    const perModule = modules.map((module) => {
      const files = [
        Aggregates.repositories(graph, module),
        Aggregates.queries(graph, module),
        Aggregates.presenters(graph, module),
      ].filter((file): file is FileSpec => file !== undefined)

      const hasPorts = graph.all('port').some((port) => port.module === module)
      const names = [
        ...(hasPorts ? ['adapters'] : []),
        ...files.map((file) => file.path.split('/').pop()?.replace('.ts', '')),
      ]

      return {
        key: `aggregate/${module}/container`,
        files: [
          {
            path: Layout.containerFile(module, 'index'),
            template: 'aggregates/container-module.ts.hbs',
            context: { files: names },
          },
          ...files,
        ],
      }
    })

    return [
      {
        key: 'aggregate/-/container',
        files: [
          {
            path: Layout.container,
            template: 'aggregates/container-root.ts.hbs',
            context: { modules },
          },
        ],
      },
      ...perModule,
    ]
  }

  private static repositories(graph: Graph, module: string) {
    const imports = new ImportSet().value('tsyringe', 'container')

    const repositories = graph
      .all('repository')
      .filter((repository) => repository.module === module)
      .sort((first, second) => first.name.localeCompare(second.name))
      .map(({ name }) => {
        const impl = `Kysely${name}`
        imports.value(
          Layout.spec(Layout.repositoryPort(module, name)),
          `${name}Token`,
        )

        imports.value(Layout.spec(Layout.repositoryImpl(module, name)), impl)

        return { token: `${name}Token`, impl }
      })

    return Aggregates.file(
      module,
      'repositories',
      'aggregates/container-repositories.ts.hbs',
      { bindings: repositories, imports: imports.render() },
      repositories.length,
    )
  }

  private static queries(graph: Graph, module: string) {
    const imports = new ImportSet().value('tsyringe', 'container')

    const queries = graph
      .all('query')
      .filter((query) => query.module === module)
      .sort((first, second) => first.name.localeCompare(second.name))
      .map(({ name }) => {
        const impl = `Kysely${name}`
        imports.value(Layout.spec(Layout.query(module, name)), `${name}Token`)

        imports.value(Layout.spec(Layout.kyselyQuery(module, name)), impl)

        return { token: `${name}Token`, impl }
      })

    return Aggregates.file(
      module,
      'queries',
      'aggregates/container-repositories.ts.hbs',
      { bindings: queries, imports: imports.render() },
      queries.length,
    )
  }

  private static presenters(graph: Graph, module: string) {
    const imports = new ImportSet()
      .value('tsyringe', 'container')
      .type('@/infra/fastify/types', 'PresenterFactory')

    const presenters = graph
      .all('controller')
      .filter((controller) => controller.module === module)
      .sort((first, second) => first.name.localeCompare(second.name))
      .map((controller) => {
        const { presenter } = ControllerKind.names(controller)
        imports.value(
          Layout.spec(Layout.presenter(module, controller.name)),
          presenter,
        )

        return { name: presenter }
      })

    return Aggregates.file(
      module,
      'presenters',
      'aggregates/container-presenters.ts.hbs',
      { presenters, imports: imports.render() },
      presenters.length,
    )
  }

  /** A file of the container of a module, or nothing when it has no binding. */
  private static file(
    module: string,
    name: string,
    template: string,
    context: Record<string, unknown>,
    count: number,
  ): FileSpec | undefined {
    if (count === 0) {
      return undefined
    }

    return { path: Layout.containerFile(module, name), template, context }
  }
}
