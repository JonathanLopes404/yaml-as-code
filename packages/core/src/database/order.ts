import { PHASES } from './consts.ts'
import type {
  Change,
  Migration,
  Snapshot,
  Table,
  Unit,
  UnitKind,
} from './types.ts'

/**
 * Puts the files of one sync in the order they can run. A foreign key that
 * would close a cycle goes to a file of its own.
 */
export class MigrationOrder {
  private readonly deferred: Unit[] = []

  private constructor(
    private readonly units: Unit[],
    private readonly before: Snapshot,
    private readonly after: Snapshot,
  ) {}

  static of(units: Unit[], before: Snapshot, after: Snapshot): Migration[] {
    return new MigrationOrder(units, before, after).compute()
  }

  private compute(): Migration[] {
    const kinds = (...list: UnitKind[]) =>
      this.units.filter((unit) => list.includes(unit.kind))

    const written = this.tables(kinds('createTable', 'updateTable'), 'add')
    const added = this.deferred.splice(0)
    const dropped = this.tables(kinds('dropTable'), 'drop')

    return [
      ...kinds('schema'),
      ...kinds('createType'),
      ...kinds('addValues'),
      ...written,
      ...added,
      ...this.deferred,
      ...dropped,
      ...kinds('dropType'),
    ].map(MigrationOrder.migration)
  }

  private static migration({ name, changes }: Unit): Migration {
    const ordered = PHASES.flatMap((phase) =>
      changes.filter((change) => change.up.operation === phase),
    )

    return {
      name,
      up: ordered.map((change) => change.up),
      down: ordered.map((change) => change.down).reverse(),
    }
  }

  /** The units of tables, each after the ones it depends on. */
  private tables(units: Unit[], mode: 'add' | 'drop'): Unit[] {
    const byTable = new Map(units.map((unit) => [unit.table as string, unit]))
    const needs = new Map(units.map((unit) => [unit, new Set<Unit>()]))
    const snapshot = mode === 'add' ? this.after : this.before
    const tables = new Map(
      Object.values(snapshot.tables).map((table) => [
        MigrationOrder.key(table),
        table,
      ]),
    )

    // Inheritance cannot be broken: a parent is created or changed before its
    // children, and dropped after them.
    for (const unit of units) {
      let parent = tables.get(unit.table as string)?.inherits

      while (parent) {
        const key = `${parent.schema}.${parent.table}`
        const other = byTable.get(key)

        if (other) {
          const [later, sooner] = mode === 'add' ? [unit, other] : [other, unit]
          needs.get(later)?.add(sooner)
        }

        parent = tables.get(key)?.inherits
      }
    }

    for (const unit of units) {
      for (const change of [...unit.changes]) {
        const target = MigrationOrder.target(change, mode)
        const other = target ? byTable.get(target) : undefined

        // Adding, only a table yet to be created has to come first.
        if (
          !other ||
          other === unit ||
          (mode === 'add' && other.kind !== 'createTable')
        ) {
          continue
        }

        const [later, sooner] = mode === 'add' ? [unit, other] : [other, unit]

        if (MigrationOrder.reaches(sooner, later, needs)) {
          this.defer(unit, change, mode)
        } else {
          needs.get(later)?.add(sooner)
        }
      }
    }

    const done = new Set<Unit>()
    const ordered: Unit[] = []

    const visit = (unit: Unit) => {
      if (done.has(unit)) {
        return
      }

      done.add(unit)
      needs.get(unit)?.forEach(visit)
      ordered.push(unit)
    }

    units.forEach(visit)

    return ordered
  }

  private static key(table: Table): string {
    return `${table.schema}.${table.name}`
  }

  /** The table a foreign key that a change adds (or drops) points at. */
  private static target(
    { up, down }: Change,
    mode: 'add' | 'drop',
  ): string | undefined {
    const key = mode === 'add' ? up : down

    return key.operation === 'addForeignKey'
      ? `${key.targetSchema}.${key.targetTable}`
      : undefined
  }

  private static reaches(
    from: Unit,
    to: Unit,
    needs: Map<Unit, Set<Unit>>,
    seen = new Set<Unit>(),
  ): boolean {
    if (from === to) {
      return true
    }

    seen.add(from)

    return [...(needs.get(from) ?? [])].some(
      (next) =>
        !seen.has(next) && MigrationOrder.reaches(next, to, needs, seen),
    )
  }

  private defer(unit: Unit, change: Change, mode: 'add' | 'drop'): void {
    const prefix = mode === 'add' ? 'add' : 'drop'
    const suffix = (unit.table as string).replace('.', '_')
    const name = `${prefix}_foreign_keys_${suffix}`
    let file = this.deferred.find((item) => item.name === name)

    if (!file) {
      const kind = mode === 'add' ? 'foreignKeys' : 'dropForeignKeys'
      file = { name, kind, changes: [] }
      this.deferred.push(file)
    }

    file.changes.push(change)
    unit.changes.splice(unit.changes.indexOf(change), 1)
  }
}
