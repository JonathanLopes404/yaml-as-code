import type { Kysely } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema.createSchema('users').execute()
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.dropSchema('users').execute()
}
