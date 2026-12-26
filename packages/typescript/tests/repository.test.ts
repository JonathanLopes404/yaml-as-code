import { execFile } from 'node:child_process'
import { readdir, symlink } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { PGlite } from '@electric-sql/pglite'
import { CamelCasePlugin, type Driver, Kysely, PGliteDialect } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sandbox } from '../../core/tests/sandbox.ts'

const SHOP = path.join(import.meta.dirname, 'fixtures/shop')

/** PGlite has no cursors: this one reads everything, then yields it. */
class StreamingDialect extends PGliteDialect {
  override createDriver(): Driver {
    const driver = super.createDriver()
    const acquire = driver.acquireConnection.bind(driver)

    driver.acquireConnection = async (options) => {
      const connection = await acquire(options)
      connection.streamQuery = async function* (query) {
        yield await connection.executeQuery(query)
      }

      return connection
    }

    return driver
  }
}

// A Postgres starts for each test.
describe('dto, repository and query', { timeout: 60_000 }, () => {
  let sandbox: Sandbox
  let db: Kysely<unknown>

  async function load(file: string) {
    return import(pathToFileURL(path.join(sandbox.root, file)).href)
  }

  async function repository(file: string, name: string) {
    const module = await load(`src/infra/repositories/kysely/${file}.ts`)

    return new module[name](db)
  }

  async function migrate(): Promise<void> {
    const folder = path.join(sandbox.root, 'migrations')

    for (const file of (await readdir(folder)).sort()) {
      const migration = await load(`migrations/${file}`)
      await migration.up(db)
    }
  }

  /** Compiles what was generated, as a strict project would. */
  async function typecheck() {
    await sandbox.write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: {
          strict: true,
          noEmit: true,
          noUnusedLocals: true,
          noUnusedParameters: true,
          skipLibCheck: true,
          target: 'ES2023',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          types: [],
        },
        include: ['src', 'migrations'],
      }),
    )

    return promisify(execFile)(path.resolve('node_modules/.bin/tsc'), [
      '-p',
      sandbox.root,
    ]).catch((error) => error)
  }

  beforeEach(async () => {
    sandbox = await Sandbox.create(SHOP)
    await sandbox.replace(
      'yac.yaml',
      'typescript\n',
      'typescript\ndatabase: postgres\n',
    )

    await symlink(
      path.resolve('node_modules'),
      path.join(sandbox.root, 'node_modules'),
    )

    db = new Kysely({
      dialect: new StreamingDialect({ pglite: new PGlite() }),
      plugins: [new CamelCasePlugin()],
    })
  })

  afterEach(async () => {
    await db.destroy()
    await sandbox.remove()
  })

  it('writes code that compiles under a strict project', async () => {
    // Arrange
    await sandbox.project.sync()

    // Act
    const result = await typecheck()

    // Assert
    expect(result.stdout).toBe('')
  })

  it('compiles when a dto and a model share a name', async () => {
    // Arrange
    await sandbox.replace(
      'manifests/users/dtos/user-summary.yaml',
      'UserSummaryDTO',
      'User',
    )

    for (const file of ['list-users', 'get-user']) {
      await sandbox.replace(
        `manifests/users/queries/${file}.yaml`,
        'type: UserSummaryDTO',
        'type: dto.User',
      )
    }

    const users = 'manifests/users/repositories/users.yaml'
    await sandbox.replace(users, 'type: User\n', 'type: model.User\n')
    // `listByRole` and `findByIdsAndRole` both give a list of it.
    await sandbox.replace(users, 'type: [User]', 'type: [dto.User]')
    await sandbox.replace(users, 'type: [User]', 'type: [dto.User]')
    await sandbox.project.sync()

    // Act
    const result = await typecheck()

    // Assert
    expect(result.stdout).toBe('')
  })

  it('saves, reads and deletes', async () => {
    // Arrange
    await sandbox.project.sync()
    await migrate()
    const { User } = await load('src/modules/users/entities/user/index.ts')
    const users = await repository('users/users', 'KyselyUsersRepository')

    // Act
    const created = (
      await users.save(User.create({ email: 'a@b.c' }))
    )._unsafeUnwrap()

    const changed = User.restore({
      id: created.id,
      email: 'z@b.c',
      role: 'admin',
    })

    await users.save(changed)
    const all = (await users.findAll())._unsafeUnwrap()
    const found = (await users.findById(created.id))._unsafeUnwrap()
    const streamed: string[] = []

    for await (const result of users.stream()) {
      streamed.push(result._unsafeUnwrap().email)
    }

    await users.delete(created.id)

    // Assert
    expect(all).toHaveLength(1)
    expect(found.email).toBe('z@b.c')
    expect(streamed).toEqual(['z@b.c'])
    expect((await users.exists(created.id))._unsafeUnwrap()).toBe(false)
  })

  it('yields the failure of a stream instead of throwing', async () => {
    // Arrange: no migrations, so there is no table.
    await sandbox.project.sync()
    const users = await repository('users/users', 'KyselyUsersRepository')

    // Act
    const results = []

    for await (const result of users.stream()) {
      results.push(result.isErr())
    }

    // Assert
    expect(results).toEqual([true])
  })

  it('returns the error of a unique, filled from the entity', async () => {
    // Arrange
    await sandbox.project.sync()
    await migrate()
    const { User } = await load('src/modules/users/entities/user/index.ts')
    const { Order } = await load('src/modules/orders/entities/order/index.ts')
    const users = await repository('users/users', 'KyselyUsersRepository')
    const orders = await repository('orders/orders', 'KyselyOrdersRepository')
    const user = (
      await users.save(User.create({ email: 'a@b.c' }))
    )._unsafeUnwrap()

    const order = (number: number) =>
      Order.create({ code: 'A', number, userId: user.id })

    await orders.save(order(1))

    // Act
    const email = await users.save(User.create({ email: 'a@b.c' }))
    const code = await orders.save(order(2))

    // Assert
    expect(email._unsafeUnwrapErr().name).toBe('EmailAlreadyInUse')
    expect(code._unsafeUnwrapErr()).toMatchObject({
      name: 'OrderCodeAlreadyInUse',
      code: 'A',
      status: 'open',
      role: null,
    })
  })

  it('does not copy a child row when the parent repository saves it', async () => {
    // Arrange
    await sandbox.project.sync()
    await migrate()
    const { Admin } = await load('src/modules/users/entities/admin/index.ts')
    const admins = await repository('users/admins', 'KyselyAdminsRepository')
    const users = await repository('users/users', 'KyselyUsersRepository')
    await admins.save(Admin.create({ email: 'a@b.c' }))

    // Act: read through the parent, and save it back.
    const [asUser] = (await users.findAll())._unsafeUnwrap()
    await users.save(asUser)

    // Assert
    expect((await users.findAll())._unsafeUnwrap()).toHaveLength(1)
  })

  it('validates a DTO', async () => {
    // Arrange
    await sandbox.project.sync()
    const { createOrderSchema } = await load(
      'src/infra/zod/schemas/orders/create-order.ts',
    )

    const tag = '00000000-0000-4000-8000-000000000000'
    const input = {
      notes: ['x'],
      tagIds: [tag, tag],
      items: [{ name: 'Pen', amount: 2 }],
    }

    // Act
    const good = createOrderSchema.safeParse(input)
    const bad = createOrderSchema.safeParse({ ...input, items: [] })

    // Assert
    expect(good.data.tagIds).toEqual(new Set([tag]))
    expect(bad.success).toBe(false)
  })

  it('keeps what was written by hand when a method is added', async () => {
    // Arrange
    await sandbox.project.sync()
    const file = 'src/infra/repositories/kysely/users/users.ts'
    await sandbox.replace(
      file,
      '    // TODO: write it with this.database',
      '    // written by hand',
    )

    await sandbox.replace(
      'manifests/users/repositories/users.yaml',
      'methods:',
      `methods:
  - name: countAll
    description: How many.
    output:
      type: integer
`,
    )

    // Act
    await sandbox.project.sync()

    // Assert
    const text = await sandbox.read(file)
    expect(text).toContain('// written by hand')
    expect(text).toContain('countAll()')
  })
})
