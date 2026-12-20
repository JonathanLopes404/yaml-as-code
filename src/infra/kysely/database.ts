import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely'
import pg from 'pg'
import type { Database } from './types'

/** Token to inject the database into a repository. */
export const DatabaseToken = Symbol('Database')

const DATE_OID = 1082

// A `date` column has no time zone, but a JS `Date` does. Without these two
// lines `pg` uses the machine's zone and shifts the day (1815-12-10 saved as
// 1815-12-09 on a UTC-3 machine). Read and write dates as UTC midnight.
pg.defaults.parseInputDatesAsUTC = true
pg.types.setTypeParser(DATE_OID, (value) => new Date(`${value}T00:00:00Z`))

/** The code says `passwordHash`; the column is `password_hash`. */
export function createDatabase(connectionString: string): Kysely<Database> {
  const pool = new pg.Pool({ connectionString })

  return new Kysely<Database>({
    dialect: new PostgresDialect({ pool }),
    plugins: [new CamelCasePlugin()],
  })
}
