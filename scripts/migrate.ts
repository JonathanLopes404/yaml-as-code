import { createDatabase } from '@/infra/kysely/database'
import { migrateToLatest } from '@/infra/kysely/migrate'

const url = process.env.DATABASE_URL

if (!url) {
  throw new Error('Set DATABASE_URL (see .env.example)')
}

const database = createDatabase(url)
const names = await migrateToLatest(database)

console.log(names.length > 0 ? names.join('\n') : 'Nothing to migrate.')

await database.destroy()
