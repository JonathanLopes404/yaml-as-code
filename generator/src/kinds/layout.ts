import { Naming } from '../naming'

/** Where each generated file lives. One place, so kinds can import each other. */
export class Layout {
  /**
   * How a file is imported: `src/modules/users/enums/user-role.ts` is
   * `@users/enums/user-role`, any other file `@/infra/...`.
   */
  static spec(file: string): string {
    const path = file
      .replace(/\.ts$/, '')
      .replace(/\/index$/, '')
      .replace(/^src\//, '')

    const inModule = /^modules\/([^/]+)\/(.+)$/.exec(path)

    return inModule ? `@${inModule[1]}/${inModule[2]}` : `@/${path}`
  }

  private static module(module: string, folder: string, name: string) {
    return `src/modules/${module}/${folder}/${Naming.kebab(name)}.ts`
  }

  /** A resource with a folder: `ports/transaction/index.ts`. */
  private static folder(module: string, folder: string, name: string) {
    return `src/modules/${module}/${folder}/${Naming.kebab(name)}/index.ts`
  }

  static enum(module: string, name: string) {
    return Layout.module(module, 'enums', name)
  }

  static error(module: string, name: string) {
    return Layout.module(module, 'errors', name)
  }

  static errorTest(module: string, name: string) {
    return `tests/unit/modules/${module}/errors/${Naming.kebab(name)}.test.ts`
  }

  static dto(module: string, name: string) {
    return Layout.module(module, 'dtos', Naming.strip(name, 'DTO'))
  }

  static dtoSchema(module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'DTO'))

    return `src/infra/zod/schemas/${module}/${file}.ts`
  }

  static schemaName(name: string) {
    return `${Naming.camel(Naming.strip(name, 'DTO'))}Schema`
  }

  /** An entity has a folder: `index.ts` holds the class, `types.ts` its props. */
  static entity(module: string, name: string) {
    return `src/modules/${module}/entities/${Naming.kebab(name)}/index.ts`
  }

  static entityTypes(module: string, name: string) {
    return `src/modules/${module}/entities/${Naming.kebab(name)}/types.ts`
  }

  static entityTest(module: string, name: string) {
    return `tests/unit/modules/${module}/entities/${Naming.kebab(name)}/index.test.ts`
  }

  static repositoryPort(module: string, name: string) {
    return Layout.folder(
      module,
      'repositories',
      Naming.strip(name, 'Repository'),
    )
  }

  static repositoryImpl(module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'Repository'))

    return `src/infra/repositories/kysely/${module}/${file}.ts`
  }

  static repositoryMapper(module: string, name: string) {
    return Layout.repositoryImpl(module, name).replace(/\.ts$/, '.mapper.ts')
  }

  static repositoryTest(module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'Repository'))

    return `tests/integration/infra/repositories/kysely/${module}/${file}.test.ts`
  }

  static port(module: string, name: string) {
    return Layout.folder(module, 'ports', name)
  }

  static query(module: string, name: string) {
    return Layout.folder(module, 'queries', Naming.strip(name, 'Query'))
  }

  static kyselyQuery(module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'Query'))

    return `src/infra/queries/kysely/${module}/${file}.ts`
  }

  static useCase(module: string, name: string) {
    return Layout.module(module, 'use-cases', Naming.strip(name, 'UseCase'))
  }

  static useCaseTest(module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'UseCase'))

    return `tests/unit/modules/${module}/use-cases/${file}.test.ts`
  }

  private static controllerFile(folder: string, module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'Controller'))

    return `src/infra/fastify/${folder}/${module}/${file}.ts`
  }

  static controller(module: string, name: string) {
    return Layout.controllerFile('controllers', module, name)
  }

  static presenter(module: string, name: string) {
    return Layout.controllerFile('presenters', module, name)
  }

  /** `routes/<version>/<module>/<name>.routes.ts`, one folder per API version. */
  static routes(version: string, module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'Controller'))

    return `src/infra/fastify/routes/${version}/${module}/${file}.routes.ts`
  }

  static presenterTest(module: string, name: string) {
    const file = Naming.kebab(Naming.strip(name, 'Controller'))

    return `tests/unit/infra/fastify/presenters/${module}/${file}.test.ts`
  }

  /** The tables of one module: `types/users.ts` exports `UsersDatabase`. */
  static kyselyTypes(module: string) {
    return `src/infra/kysely/types/${module}.ts`
  }

  static readonly kyselyTypesIndex = 'src/infra/kysely/types/index.ts'
  static readonly container = 'src/main/container/index.ts'

  /** A file of the container of one module: `container/users/queries.ts`. */
  static containerFile(module: string, file: string) {
    return `src/main/container/${module}/${file}.ts`
  }
}
