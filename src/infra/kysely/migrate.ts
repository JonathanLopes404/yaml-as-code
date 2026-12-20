import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Kysely } from 'kysely'
import {
  type Migration,
  type MigrationProvider,
  Migrator,
} from 'kysely/migration'

const FOLDER = path.resolve(import.meta.dirname, '../../../migrations')

/** Loads the files of `migrations/`: they are generated and never edited. */
class FolderProvider implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    const files = (await readdir(FOLDER)).filter((file) => file.endsWith('.ts'))
    const loaded = await Promise.all(
      files.map(async (file) => {
        const migration = await import(
          pathToFileURL(path.join(FOLDER, file)).href
        )

        return [file.replace(/\.ts$/, ''), migration as Migration] as const
      }),
    )

    return Object.fromEntries(loaded)
  }
}

/** Runs every migration that has not run yet. */
export async function migrateToLatest<DB>(db: Kysely<DB>): Promise<string[]> {
  const migrator = new Migrator({ db, provider: new FolderProvider() })
  const { error, results } = await migrator.migrateToLatest()

  if (error) {
    throw error
  }

  return (results ?? []).map((result) => result.migrationName)
}
