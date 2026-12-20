import { FieldMapper } from '../kinds/fields'
import type { Graph } from '../manifests/graph'
import { Unique } from '../manifests/unique'
import { Naming } from '../naming'
import type { ColumnSnapshot, ModelSnapshot, State } from '../state/state'

/** One migration file to write. */
export interface MigrationStep {
  /** `create_table_users`; the file is `<timestamp>_<name>.ts`. */
  name: string
  /** The model or enum that caused it, for the plan. */
  resource: string
  up: string[]
  down: string[]
}

export interface Snapshots {
  schemas: string[]
  models: Record<string, ModelSnapshot>
  enums: Record<string, string[]>
}

export class MigrationError extends Error {}

const CHAIN_INDENT = 4
const BUILTIN_SQL =
  /^(varchar\(\d+\)|text|integer|numeric\(\d+, \d+\)|boolean|date|timestamptz)$/

/** Compares the manifests with the snapshots in the state file. */
export class MigrationSteps {
  constructor(
    private readonly graph: Graph,
    private readonly state: State,
    private readonly allowDestructive: boolean,
  ) {}

  /** What the database should look like after the next sync. */
  snapshots(): Snapshots {
    const mapper = new FieldMapper(this.graph)
    const models: Record<string, ModelSnapshot> = {}

    for (const model of this.graph.all('model')) {
      const columns: Record<string, ColumnSnapshot> = {}

      for (const field of mapper.model(model)) {
        columns[field.column] = {
          sql: field.sql,
          nullable: field.nullable,
          ...(field.references && {
            references: `${field.references.schema}.${field.references.table}.${field.references.column}`,
          }),
        }
      }

      models[`${model.module}/${model.name}`] = {
        schema: model.module,
        table: Naming.table(model.name),
        ...(!model.base && { base: false as const }),
        ...(Unique.names(model).length > 0 && {
          unique: mapper.uniqueColumns(model),
        }),
        columns,
      }
    }

    const enums: Record<string, string[]> = {}

    for (const item of this.graph.all('enum')) {
      enums[`${item.module}/${item.name}`] = item.values.map(
        (member) => member.value,
      )
    }

    const modules = [
      ...this.graph.all('model').map((model) => model.module),
      ...this.graph.all('enum').map((item) => item.module),
    ]

    const schemas = [...new Set(modules)].sort()

    return { schemas, models, enums }
  }

  compute(): MigrationStep[] {
    const next = this.snapshots()

    return [
      ...this.schemaSteps(next.schemas),
      ...this.enumSteps(next.enums),
      ...this.modelSteps(next.models),
      ...this.dropSteps(next.models),
    ]
  }

  /** One Postgres schema per module, created before its first type or table. */
  private schemaSteps(next: string[]): MigrationStep[] {
    return next
      .filter((schema) => !this.state.schemas.includes(schema))
      .map((schema) => ({
        name: `create_schema_${schema}`,
        resource: `schema/${schema}`,
        up: [`await db.schema.createSchema('${schema}').execute()`],
        down: [`await db.schema.dropSchema('${schema}').execute()`],
      }))
  }

  private enumSteps(next: Record<string, string[]>): MigrationStep[] {
    const steps: MigrationStep[] = []

    for (const [key, values] of Object.entries(next)) {
      const [schema = '', name = ''] = key.split('/')
      const type = Naming.snake(name)
      const before = this.state.enums[key]

      if (!before) {
        const list = values.map((value) => `'${value}'`).join(', ')
        steps.push({
          name: `create_type_${type}`,
          resource: `enum/${key}`,
          up: [
            [
              'await db.schema',
              `  .withSchema('${schema}')`,
              `  .createType('${type}')`,
              `  .asEnum([${list}])`,
              '  .execute()',
            ].join('\n'),
          ],
          down: [
            `await db.schema.withSchema('${schema}').dropType('${type}').execute()`,
          ],
        })

        continue
      }

      const removed = before.filter((value) => !values.includes(value))

      if (removed.length > 0) {
        throw new MigrationError(
          `enum ${key} lost ${removed.join(', ')}: write that migration by hand`,
        )
      }

      const added = values.filter((value) => !before.includes(value))

      if (added.length > 0) {
        steps.push(MigrationSteps.addValues(key, schema, type, added))
      }
    }

    return steps
  }

  private static addValues(
    key: string,
    schema: string,
    type: string,
    added: string[],
  ) {
    return {
      name: `add_values_${type}`,
      resource: `enum/${key}`,
      up: added.map(
        (value) =>
          `await sql\`alter type ${schema}.${type} add value '${value}'\`.execute(db)`,
      ),
      down: ['// PostgreSQL cannot remove a value from an enum type'],
    }
  }

  private modelSteps(next: Record<string, ModelSnapshot>): MigrationStep[] {
    const steps: MigrationStep[] = []

    for (const [key, snapshot] of MigrationSteps.inOrder(next)) {
      const before = this.state.models[key]
      const step = before
        ? this.update(key, before, snapshot)
        : MigrationSteps.create(key, snapshot)

      if (step) {
        steps.push(step)
      }
    }

    return steps
  }

  /** A table after the ones its foreign keys point at. */
  private static inOrder(
    models: Record<string, ModelSnapshot>,
  ): [string, ModelSnapshot][] {
    const byTable = new Map(
      Object.entries(models).map(([key, model]) => [
        `${model.schema}.${model.table}`,
        key,
      ]),
    )

    const done = new Set<string>()
    const ordered: [string, ModelSnapshot][] = []

    const visit = (key: string) => {
      const model = models[key]

      if (done.has(key) || !model) {
        return
      }

      done.add(key)

      for (const column of Object.values(model.columns)) {
        const target =
          column.references &&
          byTable.get(column.references.split('.').slice(0, 2).join('.'))

        if (target) {
          visit(target)
        }
      }

      ordered.push([key, model])
    }

    Object.keys(models).forEach(visit)

    return ordered
  }

  /** `.addColumn(...)`, on one line when it fits in 80 columns. */
  private static column(name: string, type: string, chain: string) {
    if (!chain) {
      return `  .addColumn('${name}', ${type})`
    }

    const single = `.addColumn('${name}', ${type}, (col) => col${chain})`

    // 2 more spaces come from the function body when the file is written.
    if (single.length + CHAIN_INDENT <= 80) {
      return `  ${single}`
    }

    return `  .addColumn('${name}', ${type}, (col) =>\n    col${chain},\n  )`
  }

  private static create(key: string, model: ModelSnapshot): MigrationStep {
    const own = Object.entries(model.columns).map(([name, column]) =>
      MigrationSteps.column(
        name,
        MigrationSteps.type(column),
        MigrationSteps.constraints(column),
      ),
    )

    const unique = model.unique
      ? [
          `  .addUniqueConstraint('${Naming.uniqueConstraint(model.table, model.unique)}', [${model.unique.map((name) => `'${name}'`).join(', ')}])`,
        ]
      : []

    const now = '.notNull().defaultTo(sql`now()`)'
    const head = [
      'await db.schema',
      `  .withSchema('${model.schema}')`,
      `  .createTable('${model.table}')`,
    ]

    const up =
      model.base === false
        ? [
            ...head,
            ...own,
            MigrationSteps.primaryKey(model),
            ...unique,
            '  .execute()',
          ]
        : [
            ...head,
            "  .addColumn('id', 'serial', (col) => col.primaryKey())",
            ...own,
            MigrationSteps.column('created_at', "'timestamptz'", now),
            MigrationSteps.column('updated_at', "'timestamptz'", now),
            ...unique,
            '  .execute()',
          ]

    return {
      name: `create_table_${model.table}`,
      resource: `model/${key}`,
      up: [up.join('\n')],
      down: [
        `await db.schema.withSchema('${model.schema}').dropTable('${model.table}').execute()`,
      ],
    }
  }

  /** A join table: its rows are identified by all of its columns together. */
  private static primaryKey(model: ModelSnapshot): string {
    const columns = Object.keys(model.columns).map((name) => `'${name}'`)

    return `  .addPrimaryKeyConstraint('${model.table}_pkey', [${columns.join(', ')}])`
  }

  private update(key: string, before: ModelSnapshot, after: ModelSnapshot) {
    const up: string[] = []
    const down: string[] = []
    const table = after.table
    const from = `db.schema.withSchema('${after.schema}')`

    if (JSON.stringify(before.unique) !== JSON.stringify(after.unique)) {
      throw new MigrationError(
        `${key}: unique changed; write that migration by hand`,
      )
    }

    for (const [name, column] of Object.entries(after.columns)) {
      const old = before.columns[name]

      if (old) {
        this.guardUnchanged(key, name, old, column)
        continue
      }

      if (!column.nullable) {
        throw new MigrationError(
          `${key}: ${name} is a new required column; add "required: false" ` +
            'or write that migration by hand',
        )
      }

      const add = MigrationSteps.column(
        name,
        MigrationSteps.type(column),
        MigrationSteps.constraints(column),
      )

      up.push(
        [
          'await db.schema',
          `  .withSchema('${after.schema}')`,
          `  .alterTable('${table}')`,
          add,
          '  .execute()',
        ].join('\n'),
      )

      down.push(
        `await ${from}.alterTable('${table}').dropColumn('${name}').execute()`,
      )
    }

    for (const name of Object.keys(before.columns)) {
      if (after.columns[name]) {
        continue
      }

      this.requireDestructive(`${key}: dropping column ${name}`)
      up.push(
        `await ${from}.alterTable('${table}').dropColumn('${name}').execute()`,
      )

      down.push('// the dropped column cannot be restored automatically')
    }

    if (up.length === 0) {
      return undefined
    }

    return { name: `update_table_${table}`, resource: `model/${key}`, up, down }
  }

  private guardUnchanged(
    key: string,
    name: string,
    before: ColumnSnapshot,
    after: ColumnSnapshot,
  ) {
    if (JSON.stringify(before) === JSON.stringify(after)) {
      return
    }

    throw new MigrationError(
      `${key}: column ${name} changed (type or null); ` +
        'write that migration by hand',
    )
  }

  private dropSteps(next: Record<string, ModelSnapshot>): MigrationStep[] {
    return Object.entries(this.state.models)
      .filter(([key]) => !next[key])
      .map(([key, model]) => {
        this.requireDestructive(`${key}: dropping table ${model.table}`)

        return {
          name: `drop_table_${model.table}`,
          resource: `model/${key}`,
          up: [
            `await db.schema.withSchema('${model.schema}').dropTable('${model.table}').execute()`,
          ],
          down: ['// the dropped table cannot be restored automatically'],
        }
      })
  }

  private requireDestructive(what: string) {
    if (!this.allowDestructive) {
      throw new MigrationError(`${what} needs --allow-destructive`)
    }
  }

  private static type(column: ColumnSnapshot): string {
    return BUILTIN_SQL.test(column.sql)
      ? `'${column.sql}'`
      : `sql\`${column.sql}\``
  }

  private static constraints(column: ColumnSnapshot): string {
    const notNull = column.nullable ? '' : '.notNull()'
    const references = column.references
      ? `.references('${column.references}')`
      : ''

    return `${notNull}${references}`
  }
}
