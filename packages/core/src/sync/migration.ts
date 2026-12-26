import type { Settings } from '../config.ts'
import { SnapshotDifference } from '../database/difference.ts'
import { SafePath } from '../paths.ts'
import type {
  DatabasePlan,
  MigrationPlan,
  Options,
  Rendered,
  State,
} from './types.ts'

/** The migrations that take the database from the state to the manifests. */
export class MigrationPlanner {
  static async plan(
    root: string,
    { language }: Settings,
    { graph, templates, snapshot }: Rendered,
    state: State,
    options: Options,
  ): Promise<DatabasePlan | undefined> {
    if (!snapshot) {
      return undefined
    }

    const difference = SnapshotDifference.between(state.database, snapshot)
    const { migrations, refused, destructive } = difference

    if (migrations.length === 0 && refused.length === 0) {
      return undefined
    }

    if (options.migration === false) {
      return {
        migrations: migrations.map(({ up }) => ({ operations: up })),
        blocked: [],
      }
    }

    const blocked = [
      ...refused.map(
        (reason) =>
          `${reason}. Write the migration by hand, then: yac sync --no-migration`,
      ),
      ...(options.allowDestructive
        ? []
        : destructive.map(
            (reason) => `${reason} needs: yac sync --allow-destructive`,
          )),
    ]

    const template = language.database.migration
    const start = Date.now()
    const planned: MigrationPlan[] = []

    for (const [index, migration] of migrations.entries()) {
      const file = await SafePath.check(
        root,
        templates.pathWith(template, {
          name: migration.name,
          // A millisecond apart: migrations run in the order of their names.
          timestamp: MigrationPlanner.timestamp(new Date(start + index)),
        }),
      )

      const text = templates.render(
        template,
        language.database.context({
          template,
          graph,
          snapshot,
          migration,
          pathOf: (id, target) => templates.path(id, target),
          pathOfModule: (module) => module,
          pathOfIndex: '',
        }),
      )

      planned.push({ operations: migration.up, file: { path: file, text } })
    }

    return { migrations: planned, blocked }
  }

  /** UTC to the millisecond. */
  private static timestamp(date: Date): string {
    return date.toISOString().replace(/\D/g, '')
  }
}
