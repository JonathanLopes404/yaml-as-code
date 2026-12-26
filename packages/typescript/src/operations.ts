import {
  type ContextInput,
  DatabaseNames,
  type Input,
  type ManifestOf,
  type Method,
  type Model,
  Naming,
  type Query,
  type Repository,
  type Resource,
} from '@yaml-as-code/core'
import { Contexts } from './contexts.ts'
import { Imports } from './imports.ts'
import { Literals } from './literals.ts'
import { Properties } from './properties.ts'
import { Signatures } from './signatures.ts'
import { TypeNames } from './type-names.ts'
import type { Operation, Parameter, Property } from './types.ts'

/** The data of the templates of repositories and queries. */
export class OperationContexts {
  private static model(input: ContextInput): Resource {
    const { model } = input.resource.manifest as Repository

    return input.graph.lookup(input.resource, model, ['model']) as Resource
  }

  private static key(input: ContextInput, model: Resource): Property {
    return Properties.of(model, input.graph).find(
      (property) => property.primaryKey,
    ) as Property
  }

  private static parameters(
    names: TypeNames,
    input: Input | undefined,
  ): Parameter[] {
    if (input === undefined) {
      return []
    }

    if (typeof input === 'string') {
      return [{ name: 'input', type: names.type(input) }]
    }

    return input.map((item) => {
      const type = names.type([item.type].flat()[0] as string)

      return {
        name: item.name,
        type: Array.isArray(item.type) ? `${type}[]` : type,
      }
    })
  }

  /** What a method resolves to, and the errors it may give. */
  private static returns(
    input: ContextInput,
    names: TypeNames,
    output: Method['output'] | Query['output'],
  ): string {
    const list = Array.isArray(output.type)
    const item = names.type([output.type].flat()[0] as string)
    let value = list ? `${item}[]` : item

    if ('paginated' in output && output.paginated) {
      const from = names.to(input.pathOfShared('shared/pagination'))
      value = `${names.from(from, 'PaginatedData', true)}<${item}>`
    } else if (output.nullable) {
      value = `${item} | null`
    }

    const errors = output.errors.map((error) =>
      names.resource(
        input.graph.lookup(input.resource, error, ['error']) as Resource,
      ),
    )

    const resultAsync = names.from('neverthrow', 'ResultAsync', true)

    return `${resultAsync}<${value}, ${[...errors, 'Error'].join(' | ')}>`
  }

  private static method(
    input: ContextInput,
    names: TypeNames,
    method: Method,
  ): Operation {
    return {
      name: method.name,
      description: Contexts.comment(method.description),
      parameters: OperationContexts.parameters(names, method.input),
      returns: OperationContexts.returns(input, names, method.output),
    }
  }

  /** The errors of the `unique` of the model, by the name of the constraint. */
  private static uniqueErrors(
    input: ContextInput,
    names: TypeNames,
    model: Resource,
    variable: string,
  ) {
    const table = input.snapshot?.tables[model.id]
    const manifest = model.manifest as Model
    const properties = Properties.of(model, input.graph)

    return manifest.unique.flatMap((entry, position) => {
      const error =
        entry.error && input.graph.lookup(model, entry.error, ['error'])

      if (!error) {
        return []
      }

      const { fields } = error.manifest as ManifestOf<'error'>
      const values = fields.map((field) => {
        const source = properties.find((item) => item.name === field.name)

        if (!source) {
          return 'null'
        }

        const value = `${variable}.${field.name}`

        return source.primaryKey ? `${value} ?? null` : value
      })

      return [
        {
          constraint: table?.unique[position]?.name,
          error: names.resource(error, false),
          arguments: values.join(', '),
          usesEntity: values.some((value) => value !== 'null'),
        },
      ]
    })
  }

  /** `findById` and the others that every repository has. */
  private static base(
    names: TypeNames,
    entity: string,
    variable: string,
    key: Property,
    saveErrors: string[],
  ) {
    const resultAsync = names.from('neverthrow', 'ResultAsync', true)
    const result = names.from('neverthrow', 'Result', true)
    const id = [{ name: key.name, type: key.type }]
    const operation = (
      name: string,
      description: string,
      parameters: Parameter[],
      value: string,
      errors: string[] = [],
    ): Operation => ({
      name,
      description,
      parameters,
      returns: `${resultAsync}<${value}, ${[...errors, 'Error'].join(' | ')}>`,
    })

    return [
      operation('findById', '', id, `${entity} | null`),
      operation('exists', '', id, 'boolean'),
      operation('findAll', 'All of them, with no limit.', [], `${entity}[]`),
      {
        name: 'stream',
        description: 'All of them, one at a time.',
        parameters: [],
        returns: `AsyncIterable<${result}<${entity}, Error>>`,
      },
      operation(
        'save',
        'Inserts it, or updates the one with the same key.',
        [{ name: variable, type: entity }],
        entity,
        saveErrors,
      ),
      operation('delete', '', id, 'void'),
    ]
  }

  static port(input: ContextInput) {
    const { resource, pathOf } = input
    const manifest = resource.manifest as Repository
    const names = new TypeNames(input, pathOf('repository/port', resource), [
      resource.name,
    ])

    const model = OperationContexts.model(input)
    const entity = names.resource(model)
    const saveErrors = OperationContexts.uniqueErrors(input, names, model, '')
    const methods = [
      ...OperationContexts.base(
        names,
        entity,
        TypeNames.variable(model.name),
        OperationContexts.key(input, model),
        // The port does not construct them: it only names their types.
        saveErrors.map((item) => item.error),
      ),
      ...manifest.methods.map((method) =>
        OperationContexts.method(input, names, method),
      ),
    ].map((method) => ({
      ...method,
      signature: Signatures.of(method.name, method.parameters, method.returns),
    }))

    return {
      methods,
      imports: names
        .statements()
        .map((statement) => ({ ...statement, typeOnly: true })),
    }
  }

  static implementation(input: ContextInput) {
    const { resource, graph, pathOf, pathOfShared } = input
    const manifest = resource.manifest as Repository
    const file = pathOf('repository/implementation', resource)
    const className = `Kysely${resource.name}`
    const names = new TypeNames(input, file, [className, 'err', 'ok'])
    names.declare('neverthrow', 'ResultAsync')
    const model = OperationContexts.model(input)
    const entity = names.resource(model)
    const port = names.resource(resource)
    const variable = TypeNames.variable(model.name)
    const key = OperationContexts.key(input, model)
    const uniqueErrors = OperationContexts.uniqueErrors(
      input,
      names,
      model,
      variable,
    )

    const saveErrors = uniqueErrors.map((item) => item.error)
    const base = OperationContexts.base(
      names,
      entity,
      variable,
      key,
      saveErrors,
    )

    const signatures = Object.fromEntries(
      base.map((method) => [
        method.name,
        Signatures.of(
          method.name === 'stream' ? 'async *stream' : method.name,
          method.parameters,
          method.returns,
          ' {',
        ),
      ]),
    )

    const methods = manifest.methods.map((method) => {
      const operation = OperationContexts.method(input, names, method)

      return {
        ...operation,
        signature: Signatures.of(
          operation.name,
          // Not used until the body is written.
          operation.parameters.map((item) => ({
            ...item,
            name: `_${item.name}`,
          })),
          operation.returns,
          ' {',
        ),
      }
    })

    const mapper = names.to(pathOf('repository/mapper', resource))
    const toEntity = names.from(mapper, `to${model.name}`, false)
    const toRow = names.from(mapper, `to${model.name}Row`, false)
    const database = names.from(
      names.to(pathOfShared('database/types/index')),
      'Database',
      true,
    )

    const helpers = names.to(pathOfShared('shared/errors'))
    const toError = names.from(helpers, 'toError', false)
    const violatedConstraint =
      uniqueErrors.length > 0
        ? names.from(helpers, 'violatedConstraint', false)
        : undefined

    const table = input.snapshot?.tables[model.id]
    const usesEntity = uniqueErrors.some((item) => item.usesEntity)
    const extended = graph.resources.some((item) => item.base === model.id)

    return {
      className,
      port,
      entity,
      variable,
      key,
      table: `${Naming.camel(table?.schema ?? '')}.${Naming.camel(table?.name ?? '')}`,
      /** Its rows also show the rows of the tables that inherit it. */
      extended,
      signatures,
      methods,
      uniqueErrors,
      usesEntity,
      saveErrorSignature: Signatures.of(
        'private saveError',
        [
          { name: 'error', type: 'unknown' },
          ...(usesEntity ? [{ name: variable, type: entity }] : []),
        ],
        [...saveErrors, 'Error'].join(' | '),
        ' {',
      ),
      toEntity,
      toRow,
      database,
      toError,
      violatedConstraint,
      imports: names.statements([
        Imports.statement('kysely', ['Kysely'], true),
        Imports.statement(
          'neverthrow',
          [
            'ResultAsync',
            ...(methods.length > 0 ? ['errAsync'] : []),
            'err',
            'ok',
          ],
          false,
        ),
      ]),
    }
  }

  static mapper(input: ContextInput) {
    const { resource, graph, pathOf, pathOfShared } = input
    const model = OperationContexts.model(input)
    const names = new TypeNames(input, pathOf('repository/mapper', resource), [
      `to${model.name}`,
      `to${model.name}Row`,
    ])

    const entity = names.resource(model, false)
    const database = names.from(
      names.to(pathOfShared('database/types/index')),
      'Database',
      true,
    )

    const table = input.snapshot?.tables[model.id]
    const columns = new Map(
      table?.columns.map((column) => [column.name, column]),
    )

    const fields = Properties.of(model, graph).map((property) => {
      const column = DatabaseNames.column(property.name)
      const found = columns.get(column)
      // The database does not fill it, and the entity says it may be missing.
      const required =
        property.primaryKey &&
        found?.sqlType !== 'serial' &&
        found?.default === undefined

      return {
        name: property.name,
        column: Naming.camel(column),
        cast: required ? ` as ${property.type}` : '',
      }
    })

    return {
      entity,
      variable: TypeNames.variable(model.name),
      toEntity: `to${model.name}`,
      toRow: `to${model.name}Row`,
      database,
      table: `${Naming.camel(table?.schema ?? '')}.${Naming.camel(table?.name ?? '')}`,
      fields,
      imports: names.statements([
        Imports.statement('kysely', ['Insertable', 'Selectable'], true),
      ]),
    }
  }

  static query(input: ContextInput) {
    const { resource, pathOf } = input
    const manifest = resource.manifest as Query
    const names = new TypeNames(input, pathOf('query/port', resource), [
      resource.name,
    ])

    const parameters = OperationContexts.parameters(names, manifest.input)
    const returns = OperationContexts.returns(input, names, manifest.output)

    return {
      parameters,
      returns,
      signature: Signatures.of('execute', parameters, returns),
      imports: names
        .statements()
        .map((statement) => ({ ...statement, typeOnly: true })),
    }
  }

  static queryImplementation(input: ContextInput) {
    const { resource, pathOf, pathOfShared } = input
    const manifest = resource.manifest as Query
    const file = pathOf('query/implementation', resource)
    const className = `Kysely${resource.name}`
    const names = new TypeNames(input, file, [className, 'errAsync'])
    const port = names.resource(resource)
    const parameters = OperationContexts.parameters(names, manifest.input)
    const returns = OperationContexts.returns(input, names, manifest.output)
    const database = names.from(
      names.to(pathOfShared('database/types/index')),
      'Database',
      true,
    )

    return {
      className,
      port,
      database,
      message: Literals.of(`${resource.name} is not implemented`),
      signature: Signatures.of(
        'execute',
        parameters.map((item) => ({ ...item, name: `_${item.name}` })),
        returns,
        ' {',
      ),
      imports: names.statements([
        Imports.statement('kysely', ['Kysely'], true),
        Imports.statement('neverthrow', ['errAsync'], false),
      ]),
    }
  }
}
