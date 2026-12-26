import type { Graph } from '../manifests/graph.ts'
import { Relations } from '../manifests/relations.ts'
import type { Resource } from '../manifests/types.ts'
import type { Field, Model, NativeType } from '../spec/types.ts'
import { DEFAULT_LENGTH, SQL_TYPES } from './consts.ts'
import { DatabaseNames } from './names.ts'
import type {
  Column,
  ColumnDefault,
  EnumType,
  ForeignKey,
  Snapshot,
  Table,
} from './types.ts'

/** What the database should look like for these manifests. */
export class SnapshotBuilder {
  static build(graph: Graph): Snapshot {
    const enums: EnumType[] = []
    const tables: Record<string, Table> = {}

    for (const resource of graph.resources) {
      const { manifest } = resource

      if (manifest.kind === 'enum') {
        enums.push({
          schema: DatabaseNames.schema(resource.module),
          name: DatabaseNames.enum(resource.name),
          values: manifest.values.map((item) => item.value),
        })
      }

      if (manifest.kind === 'model') {
        tables[resource.id] = SnapshotBuilder.table(graph, resource, manifest)

        for (const item of Relations.toMany(manifest)) {
          tables[`${resource.id}#${item.name}`] = SnapshotBuilder.joinTable(
            graph,
            resource,
            item.name,
            graph.model(resource, item.model),
          )
        }
      }
    }

    const schemas = [
      ...new Set([...enums, ...Object.values(tables)].map((it) => it.schema)),
    ]

    return { schemas: schemas.sort(), enums, tables }
  }

  private static table(graph: Graph, resource: Resource, model: Model): Table {
    const name = DatabaseNames.table(model)
    const columns = model.fields.map((field) =>
      SnapshotBuilder.column(graph, resource, field),
    )

    const foreignKeys = Relations.toOne(model).map((item) => {
      const target = graph.model(resource, item.model)
      const column = DatabaseNames.column(`${item.name}Id`)

      columns.push({
        name: column,
        sqlType: SnapshotBuilder.keyType(graph, target),
        nullable: !item.required,
      })

      return SnapshotBuilder.foreignKey(graph, name, column, target, false)
    })

    const unique = model.unique.map((entry) => {
      const names = [entry.fields].flat().map((item) => {
        const relation = Relations.toOne(model).find(
          (relationship) => relationship.name === item,
        )

        return DatabaseNames.column(relation ? `${item}Id` : item)
      })

      return { name: `${name}_${names.join('_')}_key`, columns: names }
    })

    const table = {
      schema: DatabaseNames.schema(resource.module),
      name,
      columns,
      foreignKeys,
      unique,
    }

    if (!resource.base) {
      return table
    }

    const base = graph.get(resource.base) as Resource
    const parent = SnapshotBuilder.table(graph, base, base.manifest as Model)
    const inherited = new Set(parent.columns.map((column) => column.name))

    return {
      ...table,
      columns: columns.map((column) =>
        inherited.has(column.name) ? { ...column, inherited: true } : column,
      ),
      inherits: { schema: parent.schema, table: parent.name },
    }
  }

  private static joinTable(
    graph: Graph,
    source: Resource,
    relationship: string,
    target: Resource,
  ): Table {
    const name = DatabaseNames.joinTable(source.manifest as Model, relationship)
    const sides = [source, target].map((side) => ({
      side,
      column: `${DatabaseNames.column(side.name)}_id`,
    }))

    return {
      schema: DatabaseNames.schema(source.module),
      name,
      columns: sides.map(({ side, column }) => ({
        name: column,
        sqlType: SnapshotBuilder.keyType(graph, side),
        nullable: false,
      })),
      compositeKey: sides.map(({ column }) => column),
      foreignKeys: sides.map(({ side, column }) =>
        SnapshotBuilder.foreignKey(graph, name, column, side, true),
      ),
      unique: [],
    }
  }

  private static foreignKey(
    graph: Graph,
    table: string,
    column: string,
    target: Resource,
    cascade: boolean,
  ): ForeignKey {
    return {
      name: `${table}_${column}_fkey`,
      column,
      targetSchema: DatabaseNames.schema(target.module),
      targetTable: DatabaseNames.table(target.manifest as Model),
      targetColumn: DatabaseNames.column(graph.primaryKey(target).field.name),
      cascade,
    }
  }

  /** The type of a column that points at the primary key of `model`. */
  private static keyType(graph: Graph, model: Resource): string {
    const { field, type } = graph.primaryKey(model)

    return SnapshotBuilder.sqlType(graph, model, field, type)
  }

  private static column(
    graph: Graph,
    resource: Resource,
    field: Field,
  ): Column {
    const type = graph.fieldType(resource, field.type)
    const column: Column = {
      name: DatabaseNames.column(field.name),
      sqlType: '',
      nullable: !field.required,
    }

    if (type.form === 'enum') {
      const { name, module, manifest } = type.resource
      column.sqlType = `${DatabaseNames.schema(module)}.${DatabaseNames.enum(name)}`
      column.enum = true

      if (field.default !== undefined && manifest.kind === 'enum') {
        const value = manifest.values.find(
          (item) => item.name === field.default,
        )?.value

        column.default = { kind: 'value', value: value as string }
      }

      return column
    }

    column.sqlType = SnapshotBuilder.sqlType(graph, resource, field, type.type)

    if (field.primary_key) {
      column.primaryKey = true

      if (type.type === 'integer') {
        column.sqlType = 'serial'
      }
    }

    const value = SnapshotBuilder.default(field, type.type)

    return value ? { ...column, default: value } : column
  }

  private static default(
    field: Field,
    type: NativeType,
  ): ColumnDefault | undefined {
    if (field.primary_key && type === 'uuid') {
      return { kind: 'uuid' }
    }

    if (field.default === undefined) {
      return undefined
    }

    return type === 'date' || type === 'datetime'
      ? { kind: 'now' }
      : { kind: 'value', value: field.default }
  }

  private static sqlType(
    graph: Graph,
    resource: Resource,
    field: Field,
    type: NativeType,
  ): string {
    if (type !== 'string') {
      return SQL_TYPES[type]
    }

    const resolved = graph.fieldType(resource, field.type)
    const custom =
      resolved.form === 'custom' &&
      resolved.resource.manifest.kind === 'custom_field_type'
        ? resolved.resource.manifest
        : undefined

    const length =
      field.length ??
      field.max_length ??
      custom?.length ??
      custom?.max_length ??
      DEFAULT_LENGTH

    return `varchar(${length})`
  }
}
