import type { Generated } from 'kysely'

/** The columns every table has. The generated tables extend it. */
export type BaseTable = {
  id: Generated<number>
  createdAt: Generated<Date>
  updatedAt: Generated<Date>
}
