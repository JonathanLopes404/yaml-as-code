import type { Kysely } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .withSchema('users')
    .createType('user_role')
    .asEnum(['admin', 'member'])
    .execute()
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.withSchema('users').dropType('user_role').execute()
}
