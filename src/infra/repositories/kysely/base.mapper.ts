import type { Insertable, Selectable } from 'kysely'

/** Converts between a table row (camelCase) and a domain entity. */
export interface BaseMapper<Entity, Table> {
  toDomain(row: Selectable<Table>): Entity
  toPersistence(entity: Entity): Insertable<Table>
}
