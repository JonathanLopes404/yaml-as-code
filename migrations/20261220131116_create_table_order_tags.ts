import type { Kysely } from 'kysely'

export async function up(db: Kysely<unknown>): Promise<void> {
  await db.schema
    .withSchema('orders')
    .createTable('order_tags')
    .addColumn('order_id', 'integer', (col) =>
      col.notNull().references('orders.orders.id'),
    )
    .addColumn('tag_id', 'integer', (col) =>
      col.notNull().references('orders.tags.id'),
    )
    .addPrimaryKeyConstraint('order_tags_pkey', ['order_id', 'tag_id'])
    .execute()
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await db.schema.withSchema('orders').dropTable('order_tags').execute()
}
