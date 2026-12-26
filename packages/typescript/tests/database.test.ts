import { execFile } from 'node:child_process'
import { readdir, symlink } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { PGlite } from '@electric-sql/pglite'
import { CamelCasePlugin, Kysely, PGliteDialect, sql } from 'kysely'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sandbox } from '../../core/tests/sandbox.ts'

/** A small project that uses everything the database layer does. */
const SHOP = path.join(import.meta.dirname, 'fixtures/shop')

interface Migration {
  up: (db: Kysely<unknown>) => Promise<void>
  down: (db: Kysely<unknown>) => Promise<void>
}

// A Postgres starts for each test.
describe('database', { timeout: 30_000 }, () => {
  let sandbox: Sandbox
  let db: Kysely<Record<string, Record<string, unknown>>>

  async function migrations(): Promise<Migration[]> {
    const folder = path.join(sandbox.root, 'migrations')
    const files = (await readdir(folder)).sort()

    return Promise.all(
      files.map((file) => import(pathToFileURL(path.join(folder, file)).href)),
    )
  }

  async function up(files: Migration[]): Promise<void> {
    for (const file of files) {
      await file.up(db as unknown as Kysely<unknown>)
    }
  }

  async function down(files: Migration[]): Promise<void> {
    for (const file of [...files].reverse()) {
      await file.down(db as unknown as Kysely<unknown>)
    }
  }

  async function names(): Promise<string[]> {
    const files = await readdir(path.join(sandbox.root, 'migrations'))

    return files.sort().map((file) => file.replace(/^\d+_|\.ts$/g, ''))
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
    ])
  }

  async function load(file: string) {
    return import(pathToFileURL(path.join(sandbox.root, file)).href)
  }

  beforeEach(async () => {
    sandbox = await Sandbox.create(SHOP)
    await sandbox.replace(
      'yac.yaml',
      'typescript\n',
      'typescript\ndatabase: postgres\n',
    )

    // The migrations import `kysely`.
    await symlink(
      path.resolve('node_modules'),
      path.join(sandbox.root, 'node_modules'),
    )

    db = new Kysely({
      dialect: new PGliteDialect({ pglite: new PGlite() }),
      plugins: [new CamelCasePlugin()],
    })
  })

  afterEach(async () => {
    await db.destroy()
    await sandbox.remove()
  })

  it('creates a schema that works, and undoes it', async () => {
    // Arrange
    await sandbox.project.sync()
    const files = await migrations()

    // Act
    await up(files)
    await db
      .insertInto('users.admins')
      .values({ email: 'a@b.c' })
      .executeTakeFirstOrThrow()

    await db.insertInto('users.users').values({ email: 'c@d.e' }).execute()
    await db
      .insertInto('orders.orders')
      .values({ code: 'A', number: 1, userId: 2 })
      .execute()

    // Assert
    const admin = await db
      .selectFrom('users.admins')
      .selectAll()
      .executeTakeFirst()

    expect(admin).toEqual({ id: 1, email: 'a@b.c', role: 'member', level: 1 })
    const order = await db
      .selectFrom('orders.orders')
      .selectAll()
      .executeTakeFirst()

    expect(order).toMatchObject({ status: 'open', note: "it's" })
    expect(order?.createdAt).toBeInstanceOf(Date)
    await expect(
      db
        .insertInto('orders.orders')
        .values({ code: 'A', number: 2, userId: 2 })
        .execute(),
    ).rejects.toThrow('orders_code_key')

    await expect(
      db.insertInto('users.admins').values({ id: 1, email: 'x' }).execute(),
    ).rejects.toThrow('admins_pkey')

    // The parent lists its children, but Postgres inheritance stops there:
    // a foreign key and a `unique` of the parent do not reach them.
    expect(
      await db.selectFrom('users.users').select('email').execute(),
    ).toHaveLength(2)

    await expect(
      db
        .insertInto('orders.orders')
        .values({ code: 'B', number: 1, userId: 1 })
        .execute(),
    ).rejects.toThrow('orders_user_id_fkey')

    await db.insertInto('users.users').values({ email: 'a@b.c' }).execute()
    await down(files)
    const left = await sql<{ name: string }>`
      select schema_name as name from information_schema.schemata
      where schema_name in ('users', 'orders')
    `.execute(db)

    expect(left.rows).toEqual([])
  })

  it('writes the errors, with their fields and tests', async () => {
    // Arrange
    // Act
    await sandbox.project.sync()

    // Assert
    const error = await sandbox.read(
      'src/modules/orders/errors/order-code-already-in-use.ts',
    )

    expect(error).toContain('readonly status: OrderStatus,')
    expect(error).toContain('readonly role: Role | null,')
    expect(error).toContain("super('Order code already in use')")

    const test = await sandbox.read(
      'tests/unit/modules/orders/errors/order-code-already-in-use.test.ts',
    )

    expect(test).toContain("new OrderCodeAlreadyInUse('sample', ")
    expect(test).not.toContain('import { Role }')
    await expect(typecheck()).resolves.toMatchObject({ stdout: '' })
  })

  it('makes the class of a child extend the class of its base', async () => {
    // Arrange: three levels, with a default and an enum from the top, and a
    // child with the same name as its base.
    await sandbox.replace(
      'manifests/users/models/user.yaml',
      'unique:',
      `  - name: kind
    description: K.
    type: Role
    default: ADMIN

unique:`,
    )

    await sandbox.write(
      'manifests/users/models/owner.yaml',
      'kind: model\nname: Owner\nmodule: users\ndescription: O.\nextends: Admin\n',
    )

    await sandbox.write(
      'manifests/orders/models/user.yaml',
      'kind: model\nname: User\nmodule: orders\ndescription: U.\ntable: buyers\nextends: users.User\n',
    )

    await sandbox.project.sync()
    const entities = 'src/modules/users/entities'
    // A method written by hand on the base.
    await sandbox.replace(
      `${entities}/user/index.ts`,
      '  /** A new User',
      `  describe(): string {
    return \`\${this.props.email} \${this.props.kind}\`
  }

  /** A new User`,
    )

    // Act
    const { User } = await load(`${entities}/user/index.ts`)
    const { Owner } = await load(`${entities}/owner/index.ts`)
    const owner = Owner.create({ email: 'a@b.c' })

    // Assert
    expect(owner).toBeInstanceOf(User)
    expect(owner.describe()).toBe('a@b.c admin')
    const types = 'src/infra/kysely/types'
    await expect(sandbox.read(`${types}/users.ts`)).resolves.toContain(
      'export interface AdminsTable extends UsersTable {\n  level: ',
    )

    // A table of another module, and one that adds nothing.
    await expect(sandbox.read(`${types}/orders.ts`)).resolves.toContain(
      'export type BuyersTable = UsersTable',
    )

    await expect(sandbox.read(`${types}/users.ts`)).resolves.toContain(
      'export type OwnersTable = AdminsTable',
    )

    await expect(typecheck()).resolves.toMatchObject({ stdout: '' })
  })

  it('writes one migration for each thing, in order', async () => {
    // Arrange
    // Act
    await sandbox.project.sync()

    // Assert
    expect(await names()).toEqual([
      'create_schema_orders',
      'create_schema_users',
      'create_type_orders_order_status',
      'create_type_users_role',
      'create_table_users_users',
      'create_table_orders_orders',
      'create_table_orders_tags',
      'create_table_orders_order_tags',
      'create_table_users_admins',
    ])
  })

  it('splits the foreign key that closes a cycle', async () => {
    // Arrange
    await sandbox.replace(
      'manifests/users/models/user.yaml',
      'unique:',
      `relationships:
  - name: lastOrder
    description: L.
    type: belongs_to
    model: orders.Order
    required: false
unique:`,
    )

    // Act
    await sandbox.project.sync()

    // Assert
    expect(await names()).toContainEqual(
      expect.stringMatching(/^add_foreign_keys_/),
    )

    const files = await migrations()
    await up(files)
    await down(files)
  })

  it('adds to a parent and creates its child in one sync', async () => {
    // Arrange
    await sandbox.project.sync()
    const created = await migrations()
    await sandbox.replace(
      'manifests/users/models/user.yaml',
      'unique:\n  - fields: email\n',
      `  - name: nickname
    description: Nick.
    type: string
    required: false

unique:
  - fields: [email, nickname]
`,
    )

    await sandbox.write(
      'manifests/users/models/guest.yaml',
      'kind: model\nname: Guest\nmodule: users\ndescription: G.\nextends: User\n',
    )

    // Act
    await sandbox.project.sync()

    // Assert
    const all = await migrations()
    await up(all)
    await db
      .insertInto('users.guests')
      .values({ email: 'a', nickname: 'n' })
      .execute()

    expect((await names()).slice(created.length)).toEqual([
      'update_table_users_users',
      'update_table_users_admins',
      'create_table_users_guests',
    ])
  })

  it('leaves no migration behind when one cannot be written', async () => {
    // Arrange
    await sandbox.write(
      '.yac/templates/database/migration.hbs',
      '---\npath: migrations/{{name}}/index.ts\n---\n',
    )

    // A file where the folder of the third migration should be.
    await sandbox.write('migrations/create_type_orders_order_status', '')

    // Act
    const sync = sandbox.project.sync()

    // Assert
    await expect(sync).rejects.toThrow()
    expect(
      await sandbox.exists('migrations/create_schema_orders/index.ts'),
    ).toBe(false)

    expect(await sandbox.exists('.yac/state.json')).toBe(false)
  })

  it('separates the statements of a migration with a blank line', async () => {
    // Arrange
    // Act
    await sandbox.project.sync()

    // Assert
    const folder = path.join(sandbox.root, 'migrations')

    for (const file of await readdir(folder)) {
      const text = await sandbox.read(`migrations/${file}`)

      // No statement starts on the line right after another one ends.
      expect(text).not.toMatch(/\)\n {2}(await |\/\/ )/)
    }
  })

  it('writes code that type checks', async () => {
    // Arrange
    // Act
    await sandbox.project.sync()

    // Assert
    await expect(typecheck()).resolves.toMatchObject({ stdout: '' })
  })

  it('writes only the difference afterwards', async () => {
    // Arrange
    await sandbox.project.sync()
    await sandbox.replace(
      'manifests/users/models/user.yaml',
      'unique:\n  - fields: email\n',
      `  - name: nickname
    description: Nick.
    type: string
    required: false

unique:
  - fields: [email, nickname]
`,
    )

    await sandbox.replace(
      'manifests/orders/enums/order-status.yaml',
      'value: paid\n',
      'value: paid\n  - name: SENT\n    value: sent\n',
    )

    // Act
    await sandbox.project.sync()
    const again = await sandbox.project.plan()

    // Assert
    expect(again.hasChanges).toBe(false)
    await up(await migrations())
    await db
      .insertInto('users.admins')
      .values({ email: 'a', nickname: 'n' })
      .execute()

    const columns = await sql<{ name: string }>`
      select column_name as name from information_schema.columns
      where table_name = 'admins' order by ordinal_position
    `.execute(db)

    expect(columns.rows.map((row) => row.name)).toContain('nickname')
  })

  it('writes nothing when data would be lost', async () => {
    // Arrange
    await sandbox.project.sync()
    await sandbox.replace(
      'manifests/orders/models/tag.yaml',
      '  - name: name\n    description: Text.\n    type: string\n',
      '',
    )

    // Act
    const sync = sandbox.project.sync()

    // Assert
    await expect(sync).rejects.toThrow('--allow-destructive')
    const created = await migrations()
    await sandbox.project.sync({ allowDestructive: true })
    const all = await migrations()
    expect(all).toHaveLength(created.length + 1)
    await up(all)
    await expect(down(all.slice(created.length))).rejects.toThrow(
      'cannot be undone',
    )
  })

  it('records a change that was written by hand', async () => {
    // Arrange
    await sandbox.project.sync()
    await sandbox.replace(
      'manifests/users/models/user.yaml',
      'max_length: 120',
      'max_length: 200',
    )

    await expect(sandbox.project.sync()).rejects.toThrow('--no-migration')

    // Act
    const before = await migrations()
    await sandbox.project.sync({ migration: false })

    // Assert
    expect((await sandbox.project.plan()).hasChanges).toBe(false)
    expect(await migrations()).toHaveLength(before.length)
  })
})
