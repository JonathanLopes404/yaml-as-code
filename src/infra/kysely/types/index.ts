// @generated. Do not edit; change the manifests in manifests/ instead.
import type { OrdersDatabase } from './orders'
import type { UsersDatabase } from './users'

// Keyed by schema: two modules may each have a table of the same name. Code
// that works inside one module types its connection with `<Module>Database`.
type Qualified<Schema extends string, Tables> = {
  [Table in keyof Tables & string as `${Schema}.${Table}`]: Tables[Table]
}

export type Database = Qualified<'orders', OrdersDatabase> &
  Qualified<'users', UsersDatabase>
