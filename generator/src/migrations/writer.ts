import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { MigrationStep } from './steps'

/** Writes the migration files; an existing migration is never touched. */
export class MigrationWriter {
  /** `20261219120000` from a date, in UTC. */
  static stamp(date: Date): string {
    return date.toISOString().replace(/\D/g, '').slice(0, 14)
  }

  /** File names for the steps, one second apart so they keep their order. */
  static names(steps: MigrationStep[], start: Date): string[] {
    return steps.map((step, index) => {
      const at = new Date(start.getTime() + index * 1000)

      return `${MigrationWriter.stamp(at)}_${step.name}.ts`
    })
  }

  static text(step: MigrationStep): string {
    const body = (statements: string[]) =>
      statements
        .map((statement) =>
          statement
            .split('\n')
            .map((line) => `  ${line}`)
            .join('\n'),
        )
        .join('\n')

    const uses = [...step.up, ...step.down].some((line) =>
      line.includes('sql`'),
    )

    const kysely = uses
      ? 'import { type Kysely, sql }'
      : 'import type { Kysely }'

    return [
      `${kysely} from 'kysely'`,
      '',
      'export async function up(db: Kysely<unknown>): Promise<void> {',
      body(step.up),
      '}',
      '',
      'export async function down(db: Kysely<unknown>): Promise<void> {',
      body(step.down),
      '}',
      '',
    ].join('\n')
  }

  static async write(root: string, file: string, step: MigrationStep) {
    const dir = path.join(root, 'migrations')
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, file), MigrationWriter.text(step))
  }
}
