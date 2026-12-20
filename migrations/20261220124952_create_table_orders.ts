import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .withSchema('orders')
    .createTable('orders')
    .addColumn('id', 'serial', (col) => col.primaryKey())
    .addColumn('code', 'varchar(12)', (col) => col.notNull())
    .addColumn('total', 'numeric(12, 2)', (col) => col.notNull())
    .addColumn('note', 'text')
    .addColumn('user_id', 'integer', (col) =>
      col.notNull().references('users.users.id'),
    )
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('orders_code_key', ['code'])
    .execute()
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.withSchema('orders').dropTable('orders').execute()
}
