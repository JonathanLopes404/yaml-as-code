import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .withSchema('orders')
    .createTable('tags')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('label', 'varchar(40)', (col) => col.notNull())
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('tags_label_key', ['label'])
    .execute()
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.withSchema('orders').dropTable('tags').execute()
}
