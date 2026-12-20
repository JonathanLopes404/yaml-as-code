import type { ManifestOf } from '../manifests/types'
import { Unique } from '../manifests/unique'
import { Naming } from '../naming'
import { FieldMapper } from './fields'
import { ImportSet } from './imports'
import { Layout } from './layout'
import { MethodViews } from './methods'
import type { FileSpec, RenderInput } from './types'

const WIDTH = 80

export class RepositoryKind {
  static render(input: RenderInput): FileSpec[] {
    const manifest = input.resource.manifest

    if (manifest.kind !== 'repository') {
      return []
    }

    return [
      RepositoryKind.port(input),
      RepositoryKind.impl(input),
      RepositoryKind.mapper(input),
      RepositoryKind.test(input),
    ]
  }

  private static model({ resource, graph }: RenderInput) {
    const manifest = resource.manifest

    if (manifest.kind !== 'repository') {
      throw new Error('not a repository')
    }

    const model = graph.require('model', manifest.model)
    const fields = new FieldMapper(graph).model(model)

    const table = Naming.table(model.name)
    // Keyed `schema.table` in `Database`; the columns are camelCase.
    const key = `${model.module}.${Naming.camel(table)}`

    return { manifest, model, fields, table, key }
  }

  /** The error `save` returns for a duplicate, and the constraint that raises it. */
  private static duplicate({ graph }: RenderInput, model: ManifestOf<'model'>) {
    const name = Unique.error(model)

    if (!name) {
      return undefined
    }

    const error = graph.require('error', name)
    const columns = new FieldMapper(graph).uniqueColumns(model)

    return {
      name,
      spec: Layout.spec(Layout.error(error.module, name)),
      constraint: Naming.uniqueConstraint(Naming.table(model.name), columns),
    }
  }

  private static port(input: RenderInput): FileSpec {
    const { manifest, model } = RepositoryKind.model(input)
    const duplicate = RepositoryKind.duplicate(input, model)
    const imports = new ImportSet()
      .type('@core/repositories/base', 'BaseRepository')
      .type(Layout.spec(Layout.entity(model.module, model.name)), model.name)

    if (manifest.methods.length > 0) {
      imports.type('neverthrow', 'ResultAsync')
    }

    if (duplicate) {
      imports.type(duplicate.spec, duplicate.name)
    }

    const methods = MethodViews.build(manifest.methods, input.graph, imports)

    return {
      path: Layout.repositoryPort(manifest.module, manifest.name),
      template: 'repository/port.ts.hbs',
      context: {
        name: manifest.name,
        description: manifest.description,
        model: model.name,
        saveError: duplicate?.name,
        methods,
        imports: imports.render(),
      },
    }
  }

  private static impl(input: RenderInput): FileSpec {
    const { manifest, model, key } = RepositoryKind.model(input)
    const className = `Kysely${manifest.name}`
    const mapperName = RepositoryKind.mapperName(manifest.name)
    const duplicate = RepositoryKind.duplicate(input, model)
    const imports = new ImportSet()
      .value('tsyringe', 'inject', 'injectable')
      .type('kysely', 'Kysely')
      .value('@/infra/kysely/database', 'DatabaseToken')
      .type('@/infra/kysely/types', 'Database')
      .value('@/infra/repositories/kysely/base', 'KyselyBaseRepository')
      .value(
        Layout.spec(Layout.repositoryMapper(manifest.module, manifest.name)),
        mapperName,
      )
      .type(Layout.spec(Layout.entity(model.module, model.name)), model.name)
      .type(
        Layout.spec(Layout.repositoryPort(manifest.module, manifest.name)),
        manifest.name,
      )

    if (manifest.methods.length > 0) {
      imports.value('neverthrow', 'errAsync').type('neverthrow', 'ResultAsync')
    }

    if (duplicate) {
      imports.value(duplicate.spec, duplicate.name)
    }

    const methods = MethodViews.build(manifest.methods, input.graph, imports)
    const generics = [model.name, `'${key}'`, duplicate?.name]
    const extendsClause = `KyselyBaseRepository<${generics.filter(Boolean).join(', ')}>`

    return {
      path: Layout.repositoryImpl(manifest.module, manifest.name),
      template: 'repository/impl.ts.hbs',
      context: {
        name: manifest.name,
        description: manifest.description,
        model: model.name,
        table: key,
        mapperName,
        duplicate,
        methods,
        classHeader: RepositoryKind.header(
          className,
          extendsClause,
          manifest.name,
        ),
        imports: imports.render(),
      },
    }
  }

  private static mapper(input: RenderInput): FileSpec {
    const { manifest, model, fields, table } = RepositoryKind.model(input)
    const tableType = `${Naming.pascal(table)}Table`
    const imports = new ImportSet()
      .type('kysely', 'Insertable', 'Selectable')
      .type(`@/infra/kysely/types/${model.module}`, tableType)
      .type('@/infra/repositories/kysely/base.mapper', 'BaseMapper')
      .value(Layout.spec(Layout.entity(model.module, model.name)), model.name)

    return {
      path: Layout.repositoryMapper(manifest.module, manifest.name),
      template: 'repository/mapper.ts.hbs',
      context: {
        mapperName: RepositoryKind.mapperName(manifest.name),
        model: model.name,
        tableType,
        fields,
        imports: imports.render(),
      },
    }
  }

  private static test(input: RenderInput): FileSpec {
    const { manifest, model, fields } = RepositoryKind.model(input)
    const duplicate = RepositoryKind.duplicate(input, model)
    const className = `Kysely${manifest.name}`
    const imports = new ImportSet()
      .value('vitest', 'afterAll', 'beforeAll', 'beforeEach', 'describe')
      .value('vitest', 'expect', 'it')
      .type('kysely', 'Kysely')
      .type('@/infra/kysely/types', 'Database')
      .value(
        Layout.spec(Layout.repositoryImpl(manifest.module, manifest.name)),
        className,
      )
      .value(Layout.spec(Layout.entity(model.module, model.name)), model.name)
      .value('@tests/helpers/database', 'createTestDatabase', 'resetDatabase')

    if (duplicate) {
      imports.value(duplicate.spec, duplicate.name)
    }

    for (const field of fields) {
      if (field.enumRef) {
        imports.value(field.enumRef.spec, field.enumRef.name)
      }
    }

    return {
      path: Layout.repositoryTest(manifest.module, manifest.name),
      template: 'repository/impl.test.ts.hbs',
      context: {
        className,
        model: model.name,
        duplicate,
        fields: fields.map((field) => ({
          ...field,
          testValue: field.nullable ? 'null' : field.sample,
          compared: field.tsType !== 'Date',
        })),
        methods: manifest.methods.map((method) => method.name),
        imports: imports.render(),
      },
    }
  }

  private static mapperName(repository: string): string {
    return `${Naming.strip(repository, 'Repository')}Mapper`
  }

  /** One line when it fits in 80 columns, else one clause per line. */
  private static header(name: string, extend: string, implement: string) {
    const single = `export class ${name} extends ${extend} implements ${implement} {`

    if (single.length <= WIDTH) {
      return single
    }

    return `export class ${name}\n  extends ${extend}\n  implements ${implement}\n{`
  }
}
