import { FILE_PREFIXES } from './consts.ts'
import { MigrationOrder } from './order.ts'
import type {
  Change,
  Column,
  Difference,
  EnumType,
  Operation,
  Snapshot,
  Table,
  Unit,
  UnitKind,
} from './types.ts'

/** The migrations that take the database from `before` to `after`. */
export class SnapshotDifference {
  private readonly units = new Map<string, Unit>()
  private readonly refused: string[] = []
  private readonly destructive: string[] = []
  /** `<schema>.<enum>:<value>` of the values this migration adds. */
  private readonly newValues = new Set<string>()

  private constructor(
    private readonly before: Snapshot,
    private readonly after: Snapshot,
  ) {}

  static between(before: Snapshot | undefined, after: Snapshot): Difference {
    const empty: Snapshot = { schemas: [], enums: [], tables: {} }

    return new SnapshotDifference(before ?? empty, after).compute()
  }

  private compute(): Difference {
    this.schemas()
    this.enums()
    this.tables()

    return {
      migrations: MigrationOrder.of(
        [...this.units.values()],
        this.before,
        this.after,
      ),
      refused: this.refused,
      destructive: this.destructive,
    }
  }

  /** Adds a step, and the one that undoes it, to the file of its subject. */
  private add(
    kind: UnitKind,
    subject: { schema: string; table?: string; name?: string },
    up: Operation,
    down: Operation,
  ): void {
    const { schema, table, name: type } = subject
    const prefix = FILE_PREFIXES[kind]
    const name = [prefix, schema, table ?? type].filter(Boolean).join('_')
    const unit = this.units.get(name) ?? {
      name,
      kind,
      ...(table && { table: `${schema}.${table}` }),
      changes: [] as Change[],
    }

    unit.changes.push({ up, down })
    this.units.set(name, unit)
  }

  private lost(
    kind: UnitKind,
    subject: { schema: string; table?: string; name?: string },
    up: Operation,
    what: string,
  ): void {
    this.destructive.push(what)
    this.add(kind, subject, up, {
      operation: 'irreversible',
      reason: `${what} cannot be undone`,
    })
  }

  private schemas(): void {
    for (const schema of this.after.schemas) {
      if (schema !== 'public' && !this.before.schemas.includes(schema)) {
        this.add(
          'schema',
          { schema },
          { operation: 'createSchema', schema },
          { operation: 'dropSchema', schema },
        )
      }
    }
  }

  private enums(): void {
    const key = (item: EnumType) => `${item.schema}.${item.name}`
    const before = new Map(this.before.enums.map((item) => [key(item), item]))
    const after = new Set(this.after.enums.map(key))

    for (const next of this.after.enums) {
      const previous = before.get(key(next))

      if (!previous) {
        this.add(
          'createType',
          next,
          { operation: 'createEnum', ...next },
          { operation: 'dropEnum', ...next },
        )

        continue
      }

      const removed = previous.values.filter(
        (value) => !next.values.includes(value),
      )

      if (removed.length > 0) {
        this.refused.push(`enum ${key(next)} lost ${removed.join(', ')}`)
      }

      for (const value of next.values) {
        if (!previous.values.includes(value)) {
          const { schema, name } = next
          this.newValues.add(`${key(next)}:${value}`)
          this.add(
            'addValues',
            next,
            { operation: 'addEnumValue', schema, name, value },
            {
              operation: 'irreversible',
              reason: `Postgres cannot remove '${value}' from ${key(next)}`,
            },
          )
        }
      }
    }

    for (const [name, previous] of before) {
      if (!after.has(name)) {
        this.lost(
          'dropType',
          previous,
          { operation: 'dropEnum', ...previous },
          `dropping the enum ${name}`,
        )
      }
    }
  }

  private tables(): void {
    for (const [owner, next] of Object.entries(this.after.tables)) {
      const previous = this.before.tables[owner]

      if (!previous) {
        this.create(next)
        continue
      }

      if (
        previous.schema !== next.schema ||
        previous.name !== next.name ||
        String(previous.compositeKey) !== String(next.compositeKey) ||
        JSON.stringify(previous.inherits) !== JSON.stringify(next.inherits)
      ) {
        this.refused.push(
          `the table ${previous.schema}.${previous.name} changed its name, key or parent`,
        )

        continue
      }

      this.update(previous, next)
    }

    for (const [owner, previous] of Object.entries(this.before.tables)) {
      if (!this.after.tables[owner]) {
        this.drop(previous)
      }
    }
  }

  private create(table: Table): void {
    const { schema, name, columns, inherits } = table
    // A child does not get the key of its parent: it declares its own.
    const inheritedKey = columns.find((it) => it.primaryKey && it.inherited)
    const compositeKey = inheritedKey ? [inheritedKey.name] : table.compositeKey
    const at = { schema, table: name }
    const reused = Object.values(this.before.tables).some(
      (item) => item.schema === schema && item.name === name,
    )

    if (reused) {
      this.refused.push(`the table ${schema}.${name} changed owner`)
    }

    columns.forEach((column) => {
      this.checkDefault(column)
    })

    this.add(
      'createTable',
      at,
      {
        operation: 'createTable',
        ...at,
        columns: columns.filter((column) => !column.inherited),
        ...(compositeKey && { compositeKey }),
        ...(inherits && { inherits }),
      },
      { operation: 'dropTable', ...at },
    )

    for (const item of table.foreignKeys) {
      this.add(
        'createTable',
        at,
        { operation: 'addForeignKey', ...at, ...item },
        { operation: 'dropConstraint', ...at, name: item.name },
      )
    }

    for (const item of table.unique) {
      this.add(
        'createTable',
        at,
        { operation: 'addUnique', ...at, ...item },
        { operation: 'dropConstraint', ...at, name: item.name },
      )
    }
  }

  private drop(table: Table): void {
    const at = { schema: table.schema, table: table.name }

    // Its foreign keys first: two dropped tables may point at each other.
    for (const item of table.foreignKeys) {
      this.add(
        'dropTable',
        at,
        { operation: 'dropConstraint', ...at, name: item.name },
        { operation: 'addForeignKey', ...at, ...item },
      )
    }

    this.lost(
      'dropTable',
      at,
      { operation: 'dropTable', ...at },
      `dropping the table ${table.schema}.${table.name}`,
    )
  }

  private update(before: Table, after: Table): void {
    const at = { schema: after.schema, table: after.name }
    const label = `${after.schema}.${after.name}`
    const previous = new Map(before.columns.map((item) => [item.name, item]))

    for (const column of after.columns) {
      const old = previous.get(column.name)

      if (column.inherited) {
        continue
      }

      if (!old) {
        this.addColumn(at, column)
        continue
      }

      if (
        old.sqlType !== column.sqlType ||
        old.nullable !== column.nullable ||
        old.primaryKey !== column.primaryKey
      ) {
        this.refused.push(
          `the column ${label}.${column.name} changed type, null or key`,
        )

        continue
      }

      if (JSON.stringify(old.default) !== JSON.stringify(column.default)) {
        this.checkDefault(column)
        const set = { operation: 'setDefault' as const, ...at }
        this.add(
          'updateTable',
          at,
          {
            ...set,
            column: column.name,
            ...(column.default && { default: column.default }),
          },
          {
            ...set,
            column: column.name,
            ...(old.default && { default: old.default }),
          },
        )
      }
    }

    for (const old of before.columns) {
      const kept = after.columns.some((column) => column.name === old.name)

      if (!kept && !old.inherited) {
        this.lost(
          'updateTable',
          at,
          { operation: 'dropColumn', ...at, name: old.name },
          `dropping the column ${label}.${old.name}`,
        )
      }
    }

    this.constraints(at, 'addForeignKey', before.foreignKeys, after.foreignKeys)
    this.constraints(at, 'addUnique', before.unique, after.unique)
  }

  private addColumn(
    at: { schema: string; table: string },
    column: Column,
  ): void {
    if (!column.nullable && !column.default) {
      this.refused.push(
        `${at.schema}.${at.table}.${column.name} is a new required column without a default`,
      )
    }

    this.checkDefault(column)
    this.add(
      'updateTable',
      at,
      { operation: 'addColumn', ...at, column },
      { operation: 'dropColumn', ...at, name: column.name },
    )
  }

  /** Constraints that changed are dropped and added again. */
  private constraints<Item extends { name: string }>(
    at: { schema: string; table: string },
    operation: 'addForeignKey' | 'addUnique',
    before: Item[],
    after: Item[],
  ): void {
    const same = (item: Item, list: Item[]) =>
      list.some((other) => JSON.stringify(other) === JSON.stringify(item))

    const create = (item: Item) =>
      ({ operation, ...at, ...item }) as unknown as Operation

    const remove = (item: Item): Operation => ({
      operation: 'dropConstraint',
      ...at,
      name: item.name,
    })

    for (const item of before.filter((it) => !same(it, after))) {
      this.add('updateTable', at, remove(item), create(item))
    }

    for (const item of after.filter((it) => !same(it, before))) {
      this.add('updateTable', at, create(item), remove(item))
    }
  }

  /** Postgres cannot use an enum value in the transaction that adds it. */
  private checkDefault({ default: value, sqlType, name }: Column): void {
    if (
      value?.kind === 'value' &&
      this.newValues.has(`${sqlType}:${value.value}`)
    ) {
      this.refused.push(
        `the default of ${name} is a value added now: sync the new value first, then the default`,
      )
    }
  }
}
