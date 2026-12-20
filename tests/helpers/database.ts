import { PGlite } from '@electric-sql/pglite'
import { CamelCasePlugin, Kysely, PGliteDialect, sql } from 'kysely'
import { migrateToLatest } from '@/infra/kysely/migrate'
import type { Database } from '@/infra/kysely/types'

/** An in-memory Postgres (PGlite) with every migration applied. */
export async function createTestDatabase(): Promise<Kysely<Database>> {
  const database = new Kysely<Database>({
    dialect: new PGliteDialect({ pglite: new PGlite() }),
    plugins: [new CamelCasePlugin()],
  })

  await migrateToLatest(database)

  return database
}

/** Empties every table, so each test starts from nothing. */
export async function resetDatabase(database: Kysely<Database>) {
  const { rows } = await sql<{ schemaname: string; tablename: string }>`
    select schemaname, tablename from pg_tables
    where schemaname not in ('pg_catalog', 'information_schema')
      and tablename not like 'kysely_%'
  `.execute(database)

  const tables = rows
    .map((row) => `"${row.schemaname}"."${row.tablename}"`)
    .join(', ')

  if (tables) {
    await sql
      .raw(`truncate table ${tables} restart identity cascade`)
      .execute(database)
  }
}
