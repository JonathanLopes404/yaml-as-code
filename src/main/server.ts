import 'reflect-metadata'
import { join } from 'node:path'
import autoload from '@fastify/autoload'
import { container } from 'tsyringe'
import { createApp } from '@/infra/fastify'
import { createDatabase, DatabaseToken } from '@/infra/kysely/database'
import '@/main/container'

const url = process.env.DATABASE_URL

if (!url) {
  throw new Error('Set DATABASE_URL (see .env.example)')
}

container.registerInstance(DatabaseToken, createDatabase(url))

const app = createApp()

// One folder per API version and module: `routes/v1/users/` is `/v1/users`.
app.register(autoload, {
  dir: join(import.meta.dirname, '../infra/fastify/routes'),
  scriptPattern: /(?<!\.d)\.ts$/,
})

await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' })
