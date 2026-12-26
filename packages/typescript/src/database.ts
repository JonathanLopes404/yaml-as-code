import {
  type Column,
  type ColumnDefault,
  type DatabaseInput,
  DatabaseNames,
  Naming,
  type Operation,
  type Resource,
  type Table,
} from '@yaml-as-code/core'
import { COLUMN_TYPES, DATABASE_TEMPLATES } from './consts.ts'
import { Contexts } from './contexts.ts'
import { Imports } from './imports.ts'
import type { Import } from './types.ts'

/** The data of the database templates. Changing it breaks custom templates. */
export class DatabaseContexts {
  static build(input: DatabaseInput): Record<string, unknown> {
    switch (input.template) {
      case DATABASE_TEMPLATES.module:
        return DatabaseContexts.module(input)

      case DATABASE_TEMPLATES.index:
        return DatabaseContexts.index(input)

      default:
        return DatabaseContexts.migration(input)
    }
  }

  /** `orders.order_tags` is `orders.orderTags` with `CamelCasePlugin`. */
  private static key(table: Table): string {
    return `${Naming.camel(table.schema)}.${Naming.camel(table.name)}`
  }

  private static tables(input: DatabaseInput, module: string): Table[] {
    const schema = DatabaseNames.schema(module)

    return Object.values(input.snapshot.tables)
      .filter((table) => table.schema === schema)
      .sort((first, second) => first.name.localeCompare(second.name))
  }

  private static typeName(table: string): string {
    return `${Naming.pascal(table)}Table`
  }

  private static databaseName(module: string): string {
    return `${Naming.pascal(module)}Database`
  }

  private static module(input: DatabaseInput) {
    const module = input.module as string
    const tables = DatabaseContexts.tables(input, module)
    const names = tables.map((table) => DatabaseContexts.typeName(table.name))
    const used = new Set([...names, DatabaseContexts.databaseName(module)])
    const enums = new Map<string, string>()
    const imports: Import[] = []
    const file = input.pathOfModule(module)

    const enumType = (column: Column) => {
      let local = enums.get(column.sqlType)

      if (!local) {
        const target = input.graph.resources.find(
          (item) =>
            item.kind === 'enum' &&
            `${DatabaseNames.schema(item.module)}.${DatabaseNames.enum(item.name)}` ===
              column.sqlType,
        )

        if (!target) {
          return 'string'
        }

        local = Contexts.freeName(target, used)
        used.add(local)
        enums.set(column.sqlType, local)
        const name =
          local === target.name ? local : `${target.name} as ${local}`

        const from = Imports.specifier(file, input.pathOf('enum/enum', target))
        imports.push(Imports.statement(from, [name], true))
      }

      return local
    }

    const bases = new Map<string, string>()

    /** The type of the table a child inherits, imported when it is not here. */
    const baseType = ({ schema, table }: NonNullable<Table['inherits']>) => {
      const typeName = DatabaseContexts.typeName(table)

      if (schema === DatabaseNames.schema(module)) {
        return typeName
      }

      const key = `${schema}.${table}`
      let local = bases.get(key)

      if (!local) {
        const owner = input.graph.resources.find(
          (item) => DatabaseNames.schema(item.module) === schema,
        ) as Resource

        local = Contexts.freeName(
          { name: typeName, module: owner.module },
          used,
        )

        used.add(local)
        bases.set(key, local)
        const name = local === typeName ? local : `${typeName} as ${local}`
        const from = Imports.specifier(file, input.pathOfModule(owner.module))
        imports.push(Imports.statement(from, [name], true))
      }

      return local
    }

    const described = tables.map((table, index) => {
      const column = (item: Column) => ({
        name: Naming.camel(item.name),
        type: item.enum
          ? enumType(item)
          : (COLUMN_TYPES[item.sqlType.replace(/\(.*/, '')] ?? 'unknown'),
        nullable: item.nullable,
        generated: item.default !== undefined || item.sqlType === 'serial',
      })

      return {
        schema: table.schema,
        name: table.name,
        key: DatabaseContexts.key(table),
        typeName: names[index] as string,
        base: table.inherits && { name: baseType(table.inherits) },
        // What an inherited table adds; the rest comes from `base`.
        columns: table.columns.filter((item) => !item.inherited).map(column),
      }
    })

    return {
      module,
      databaseName: DatabaseContexts.databaseName(module),
      usesGenerated: described.some((table) =>
        table.columns.some((column) => column.generated),
      ),
      imports: Imports.sort(imports),
      tables: described,
    }
  }

  private static index(input: DatabaseInput) {
    const schemas = new Set(
      Object.values(input.snapshot.tables).map((table) => table.schema),
    )

    const modules = [
      ...new Set(input.graph.resources.map((item) => item.module)),
    ]
      .filter((module) => schemas.has(DatabaseNames.schema(module)))
      .sort()

    return {
      databases: modules.map(DatabaseContexts.databaseName),
      imports: Imports.sort(
        modules.map((module) =>
          Imports.statement(
            Imports.specifier(input.pathOfIndex, input.pathOfModule(module)),
            [DatabaseContexts.databaseName(module)],
            true,
          ),
        ),
      ),
    }
  }

  private static migration(input: DatabaseInput) {
    const { name, up, down } = input.migration as NonNullable<
      DatabaseInput['migration']
    >

    const steps = (list: Operation[]) => ({
      steps: list.map(DatabaseContexts.step),
      usesDatabase: list.some((item) => item.operation !== 'irreversible'),
    })

    return {
      name,
      up: steps(up),
      down: steps(down),
      usesSql: [...up, ...down].some(DatabaseContexts.usesSql),
    }
  }

  private static usesSql(item: Operation): boolean {
    const column = (value: Column) =>
      value.enum === true ||
      (value.default !== undefined && value.default.kind !== 'value')

    switch (item.operation) {
      case 'addEnumValue':
        return true

      case 'createTable':
        return item.inherits !== undefined || item.columns.some(column)

      case 'addColumn':
        return column(item.column)

      case 'setDefault':
        return item.default !== undefined && item.default.kind !== 'value'

      default:
        return false
    }
  }

  private static default(value: ColumnDefault | undefined) {
    return (
      value && {
        ...value,
        isNow: value.kind === 'now',
        isUuid: value.kind === 'uuid',
      }
    )
  }

  private static column(column: Column) {
    const [schema, type] = column.sqlType.split('.')

    return {
      ...column,
      ...(column.enum && { enumType: { schema, name: type } }),
      default: DatabaseContexts.default(column.default),
      notNull: !column.nullable && !column.primaryKey,
      modified:
        column.primaryKey === true ||
        !column.nullable ||
        column.default !== undefined,
    }
  }

  /** The operation, with a flag of its name for `{{#if}}`. */
  private static step(item: Operation): Record<string, unknown> {
    return {
      ...item,
      [item.operation]: true,
      ...(item.operation === 'createTable' && {
        columns: item.columns.map(DatabaseContexts.column),
      }),
      ...(item.operation === 'addColumn' && {
        column: DatabaseContexts.column(item.column),
      }),
      ...(item.operation === 'setDefault' && {
        default: DatabaseContexts.default(item.default),
      }),
    }
  }
}
