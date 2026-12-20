import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  Generator,
  ManifestError,
  MigrationError,
  type Plan,
  SyncError,
} from '../src'
import { Sandbox } from './sandbox'

const options = { now: () => new Date('2026-01-01T00:00:00Z') }
const USE_CASE = 'src/modules/users/use-cases/create-user.ts'
const USE_CASE_MANIFEST = 'manifests/users/use-cases/create-user.yaml'
const DTO_MANIFEST = 'manifests/users/dtos/create-user.yaml'
const MODEL_MANIFEST = 'manifests/users/models/user.yaml'

const statusOf = (plan: Plan, key: string) =>
  plan.resources.find((resource) => resource.key === key)?.status

describe('Generator', () => {
  let sandbox: Sandbox

  beforeEach(async () => {
    sandbox = await Sandbox.create()
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  describe('validate', () => {
    it('accepts the example manifests', async () => {
      // Arrange
      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).resolves.toBeUndefined()
    })

    it('rejects a use case that returns an error nobody declared', async () => {
      // Arrange
      await sandbox.replace(USE_CASE_MANIFEST, 'EmailAlreadyInUse', 'Nope')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('error Nope is not declared')
    })

    it('rejects a field that the kind does not have', async () => {
      // Arrange
      await sandbox.replace(
        DTO_MANIFEST,
        'type: password',
        'type: password\n    min_lenght: 8',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toBeInstanceOf(ManifestError)
    })
  })

  describe('plan', () => {
    it('lists what would be created and writes nothing', async () => {
      // Arrange
      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      expect(plan.hasChanges).toBe(true)
      expect(statusOf(plan, 'use_case/users/CreateUserUseCase')).toBe('create')
      expect(plan.migrations.map((step) => step.name)).toEqual([
        'create_schema_orders',
        'create_schema_users',
        'create_type_user_role',
        'create_table_users',
        'create_table_orders',
        'create_table_tags',
        'create_table_order_tags',
      ])

      expect(await sandbox.exists(USE_CASE)).toBe(false)
      expect(await sandbox.exists('.generator/state.json')).toBe(false)
    })

    it('has nothing to do right after a sync', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)

      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      expect(plan.hasChanges).toBe(false)
      expect(plan.migrations).toEqual([])
    })
  })

  describe('aliases', () => {
    const TSCONFIG = `{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }`
    const VITEST = `const alias = {\n  '@': 'src',\n}\n`

    beforeEach(async () => {
      await sandbox.write('tsconfig.json', TSCONFIG)
      await sandbox.write('vitest.config.ts', VITEST)
    })

    it('adds one alias per module to tsconfig and vitest', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const tsconfig = await sandbox.read('tsconfig.json')
      expect(tsconfig).toContain('"@users/*": ["./src/modules/users/*"]')
      expect(tsconfig).toContain('"@core/*": ["./src/modules/core/*"]')
      const vitest = await sandbox.read('vitest.config.ts')
      expect(vitest).toContain(
        "'@users': path.resolve(import.meta.dirname, 'src/modules/users')",
      )
    })

    it('shows the missing aliases in the plan and writes nothing', async () => {
      // Arrange
      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      expect(plan.aliases.map((edit) => edit.path)).toEqual([
        'tsconfig.json',
        'vitest.config.ts',
      ])

      expect(await sandbox.read('tsconfig.json')).toBe(TSCONFIG)
    })

    it('adds nothing once every module has its alias', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)

      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      expect(plan.aliases).toEqual([])
      expect(plan.hasChanges).toBe(false)
    })

    it('imports a module file through its alias', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(USE_CASE)).toContain(
        "from '@users/errors/email-already-in-use'",
      )
    })
  })

  describe('sync', () => {
    it('writes the files, the state, the base copies and the migrations', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(USE_CASE)).toContain('class CreateUserUseCase')
      const state = JSON.parse(await sandbox.read('.generator/state.json'))
      expect(
        state.resources['use_case/users/CreateUserUseCase'].specHash,
      ).toMatch(/^[0-9a-f]{16}$/)

      expect(await sandbox.exists(`.generator/base/${USE_CASE}`)).toBe(true)
      const migrations = await readdir(path.join(sandbox.root, 'migrations'))
      expect(migrations).toEqual([
        '20260101000000_create_schema_orders.ts',
        '20260101000001_create_schema_users.ts',
        '20260101000002_create_type_user_role.ts',
        '20260101000003_create_table_users.ts',
        '20260101000004_create_table_orders.ts',
        '20260101000005_create_table_tags.ts',
        '20260101000006_create_table_order_tags.ts',
      ])
    })

    it('writes the tables of each module in its own Kysely types file', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const types = await sandbox.read('src/infra/kysely/types/users.ts')
      expect(types).toContain('export interface UsersTable extends BaseTable')
      expect(types).toContain('birthDate: Date | null')
      expect(types).toContain(
        'export interface UsersDatabase {\n  users: UsersTable',
      )

      const index = await sandbox.read('src/infra/kysely/types/index.ts')
      expect(index).toContain("Qualified<'users', UsersDatabase>")
      expect(index).toContain("Qualified<'orders', OrdersDatabase>")
    })

    it('updates only what the changed manifest generates', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)
      await sandbox.replace(
        DTO_MANIFEST,
        'The data needed to create a user.',
        'What it takes to create a user.',
      )

      // Act
      const plan = await Generator.sync(sandbox.root, options)

      // Assert
      expect(statusOf(plan, 'dto/users/CreateUserDTO')).toBe('update')
      const others = plan.resources.filter(
        (resource) => resource.key !== 'dto/users/CreateUserDTO',
      )

      expect(others.every((resource) => resource.status === 'skip')).toBe(true)
    })

    it('keeps my edits when the manifest changes (three-way merge)', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)
      await sandbox.replace(
        USE_CASE,
        "return errAsync(new Error('CreateUserUseCase is not implemented'))",
        'return errAsync(new Error("my rule"))',
      )

      await sandbox.replace(
        USE_CASE_MANIFEST,
        'Creates a user with a hashed password.',
        'Registers a user.',
      )

      // Act
      const plan = await Generator.sync(sandbox.root, options)

      // Assert
      expect(statusOf(plan, 'use_case/users/CreateUserUseCase')).toBe('merge')
      const text = await sandbox.read(USE_CASE)
      expect(text).toContain('Registers a user.')
      expect(text).toContain('my rule')
    })

    it('stops on a conflict and refuses to run until it is resolved', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)
      await sandbox.replace(
        USE_CASE,
        '/** Creates a user with a hashed password. */',
        '/** My own words. */',
      )

      await sandbox.replace(
        USE_CASE_MANIFEST,
        'Creates a user with a hashed password.',
        'Registers a user.',
      )

      // Act
      const plan = await Generator.sync(sandbox.root, options)

      // Assert
      expect(statusOf(plan, 'use_case/users/CreateUserUseCase')).toBe(
        'conflict',
      )

      const marked = await sandbox.read(USE_CASE)
      expect(marked).toContain('<<<<<<< mine')
      await expect(
        Generator.sync(sandbox.root, options),
      ).rejects.toBeInstanceOf(SyncError)

      const resolved = marked.replace(
        /<<<<<<< mine[\s\S]*?>>>>>>> generated\n/,
        '/** Resolved. */\n',
      )

      await sandbox.write(USE_CASE, resolved)
      await expect(Generator.sync(sandbox.root, options)).resolves.toBeDefined()
    })

    it('refuses to overwrite a file the generator does not manage', async () => {
      // Arrange
      await sandbox.write('src/modules/users/enums/user-role.ts', '// mine\n')

      // Act
      const sync = Generator.sync(sandbox.root, options)

      // Assert
      await expect(sync).rejects.toThrow('does not manage')
      expect(await sandbox.read('src/modules/users/enums/user-role.ts')).toBe(
        '// mine\n',
      )
    })

    describe('when a manifest is removed', () => {
      const CONTROLLER_FILE = 'src/infra/fastify/controllers/users/users.ts'

      beforeEach(async () => {
        await Generator.sync(sandbox.root, options)
        await sandbox.delete('manifests/users/controllers/users.yaml')
      })

      it('deletes the files it generated', async () => {
        // Arrange
        // Act
        const plan = await Generator.sync(sandbox.root, options)

        // Assert
        expect(statusOf(plan, 'controller/users/UsersController')).toBe(
          'delete',
        )

        expect(await sandbox.exists(CONTROLLER_FILE)).toBe(false)
        expect(
          await sandbox.exists(
            'src/infra/fastify/routes/v1/users/users.routes.ts',
          ),
        ).toBe(false)
      })

      it('keeps a file that I edited', async () => {
        // Arrange
        await sandbox.replace(
          CONTROLLER_FILE,
          '/** Create a user. */',
          '/** Create a user. */ /* mine */',
        )

        // Act
        await Generator.sync(sandbox.root, options)

        // Assert
        expect(await sandbox.exists(CONTROLLER_FILE)).toBe(true)
      })

      it('deletes an edited file only with force', async () => {
        // Arrange
        await sandbox.replace(
          CONTROLLER_FILE,
          '/** Create a user. */',
          '/** Create a user. */ /* mine */',
        )

        // Act
        await Generator.sync(sandbox.root, { ...options, force: true })

        // Assert
        expect(await sandbox.exists(CONTROLLER_FILE)).toBe(false)
      })
    })
  })

  describe('field rules', () => {
    const DTO_SCHEMA = 'src/infra/zod/schemas/users/create-user.ts'
    const DTO_TYPE = 'src/modules/users/dtos/create-user.ts'

    const addField = async (yaml: string) => {
      const text = await sandbox.read(DTO_MANIFEST)
      await sandbox.write(DTO_MANIFEST, `${text}\n${yaml}`)
    }

    const schemaWith = async (yaml: string) => {
      await addField(yaml)
      await Generator.sync(sandbox.root, options)

      return sandbox.read(DTO_SCHEMA)
    }

    it('checks an exact length', async () => {
      // Arrange
      const field =
        '  - name: code\n    description: A code.\n    type: string\n    length: 6\n'

      // Act
      const schema = await schemaWith(field)

      // Assert
      expect(schema).toContain('code: z.string().length(6)')
    })

    it('caps a text with max_length', async () => {
      // Arrange
      const field =
        '  - name: code\n    description: A code.\n    type: string\n    max_length: 40\n'

      // Act
      const schema = await schemaWith(field)

      // Assert
      expect(schema).toContain('code: z.string().max(40)')
    })

    it('checks a pattern with regex', async () => {
      // Arrange
      const field =
        "  - name: code\n    description: A code.\n    type: string\n    regex: '^[A-Z]{3}$'\n"

      // Act
      const schema = await schemaWith(field)

      // Assert
      expect(schema).toContain('code: z.string().max(255).regex(/^[A-Z]{3}$/)')
    })

    it('bounds an integer with min and max', async () => {
      // Arrange
      const field =
        '  - name: seats\n    description: Seats.\n    type: integer\n    min: 1\n    max: 10\n'

      // Act
      const schema = await schemaWith(field)

      // Assert
      expect(schema).toContain('seats: z.int().min(1).max(10)')
    })

    it('fills a default and drops the null from the type', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(DTO_SCHEMA)).toContain(
        'role: z.enum(UserRole).default(UserRole.MEMBER)',
      )

      expect(await sandbox.read(DTO_TYPE)).toContain(
        'export type CreateUserDTO = z.infer<typeof createUserSchema>',
      )
    })

    it('expands a custom field type and lets the field override it', async () => {
      // Arrange
      await sandbox.write(
        'manifests/users/custom-field-types/slug.yaml',
        "kind: custom_field_type\nname: slug\nmodule: users\ndescription: A url-safe name.\ntype: string\nmax_length: 30\nregex: '^[a-z-]+$'\n",
      )

      // Act
      const schema = await schemaWith(
        '  - name: slug\n    description: Slug.\n    type: slug\n\n  - name: shortSlug\n    description: Short slug.\n    type: slug\n    max_length: 10\n',
      )

      // Assert
      expect(schema).toContain('slug: z.string().max(30).regex(/^[a-z-]+$/)')
      expect(schema).toContain(
        'shortSlug: z.string().max(10).regex(/^[a-z-]+$/)',
      )
    })

    it('gives a model only the column of a custom field type', async () => {
      // Arrange
      await sandbox.write(
        'manifests/users/custom-field-types/nick.yaml',
        'kind: custom_field_type\nname: nick\nmodule: users\ndescription: A nickname.\ntype: string\nmin_length: 3\nmax_length: 100\n',
      )

      await sandbox.replace(
        MODEL_MANIFEST,
        '    type: person_name\n\n  - name: email',
        '    type: nick\n\n  - name: email',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const migration = await sandbox.read(
        'migrations/20260101000003_create_table_users.ts',
      )

      expect(migration).toContain("'varchar(100)'")
      expect(
        await sandbox.read('src/modules/users/entities/user/types.ts'),
      ).not.toContain('min(3)')
    })

    it('adds no column that the model does not declare, besides the base ones', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const migration = await sandbox.read(
        'migrations/20260101000003_create_table_users.ts',
      )

      const entity = await sandbox.read(
        'src/modules/users/entities/user/types.ts',
      )

      expect(migration).not.toContain('status')
      expect(entity).not.toContain('status')
      expect(entity).not.toContain('activate')
    })

    it('rejects length together with max_length', async () => {
      // Arrange
      await addField(
        '  - name: code\n    description: A code.\n    type: string\n    length: 6\n    max_length: 8\n',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('length or max_length')
    })

    it('rejects a default that does not fit the type', async () => {
      // Arrange
      await addField(
        '  - name: seats\n    description: Seats.\n    type: integer\n    default: many\n',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('default')
    })

    it('rejects a field type nobody declared', async () => {
      // Arrange
      await addField(
        '  - name: code\n    description: A code.\n    type: nope\n',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('"nope"')
    })
  })

  describe('relationships', () => {
    const ORDER_MANIFEST = 'manifests/orders/models/order.yaml'

    it('adds a foreign key column to the table, the entity and the types', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const migration = await sandbox.read(
        'migrations/20260101000004_create_table_orders.ts',
      )

      expect(migration).toContain(
        ".addColumn('user_id', 'integer', (col) =>\n      col.notNull().references('users.users.id'),",
      )

      const entity = await sandbox.read(
        'src/modules/orders/entities/order/types.ts',
      )

      expect(entity).toContain('userId: number')
      const types = await sandbox.read('src/infra/kysely/types/orders.ts')
      expect(types).toContain('userId: number')
    })

    it('writes a join table for a list of models, with no entity', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const files = await readdir(path.join(sandbox.root, 'migrations'))
      const name = files.find((file) =>
        file.endsWith('create_table_order_tags.ts'),
      )

      const migration = await sandbox.read(`migrations/${name}`)
      const types = await sandbox.read('src/infra/kysely/types/orders.ts')

      expect(migration).toContain(".references('orders.orders.id')")
      expect(migration).toContain(".references('orders.tags.id')")
      expect(migration).toContain(
        ".addPrimaryKeyConstraint('order_tags_pkey', ['order_id', 'tag_id'])",
      )

      expect(migration).not.toContain('created_at')
      expect(types).toContain('export interface OrderTagsTable {')
      expect(types).toContain('orderTags: OrderTagsTable')
      expect(
        await sandbox.exists('src/modules/orders/entities/order-tag/index.ts'),
      ).toBe(false)
    })

    it('names the join model with through', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_MANIFEST,
        '    model: [Tag]\n',
        '    model: [Tag]\n    through: OrderLabel\n',
      )

      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      expect(plan.resources.map((resource) => resource.key)).toContain(
        'model/orders/OrderLabel',
      )
    })

    it('rejects a list of a model nobody declared', async () => {
      // Arrange
      await sandbox.replace(ORDER_MANIFEST, '[Tag]', '[Nope]')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('Nope is not a declared model')
    })

    it('rejects required on a list of models', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_MANIFEST,
        '    model: [Tag]\n',
        '    model: [Tag]\n    required: false\n',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('`required` is not valid')
    })

    it('creates the referenced table first', async () => {
      // Arrange
      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      const names = plan.migrations.map((step) => step.name)
      expect(names.indexOf('create_table_users')).toBeLessThan(
        names.indexOf('create_table_orders'),
      )
    })

    it('makes the column nullable when the relationship is not required', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_MANIFEST,
        '    model: User',
        '    model: User\n    required: false',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const entity = await sandbox.read(
        'src/modules/orders/entities/order/types.ts',
      )

      expect(entity).toContain('userId: number | null')
    })

    it('keeps the column without the database foreign key when not strict', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_MANIFEST,
        '    model: User',
        '    model: User\n    strict: false',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const files = await readdir(path.join(sandbox.root, 'migrations'))
      const file = files.find((name) => name.endsWith('create_table_orders.ts'))
      const migration = await sandbox.read(`migrations/${file}`)

      expect(migration).toContain("'user_id'")
      expect(migration).not.toContain('references')
    })

    it('rejects a relationship to a model that is not declared', async () => {
      // Arrange
      await sandbox.replace(ORDER_MANIFEST, 'model: User', 'model: Nobody')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'relationship user: Nobody is not a declared model',
      )
    })

    it('rejects a relationship whose column a field already has', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_MANIFEST,
        '  - name: total',
        '  - name: userId\n    description: Clash.\n    type: integer\n\n  - name: total',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('the field userId already exists')
    })
  })

  describe('queries and requests', () => {
    const CONTROLLER_MANIFEST = 'manifests/users/controllers/users.yaml'
    const ROUTES = 'src/infra/fastify/routes/v1/users/users.routes.ts'
    const CONTROLLER = 'src/infra/fastify/controllers/users/users.ts'

    it('writes the port and the Kysely class of a query', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const port = await sandbox.read(
        'src/modules/users/queries/list-users/index.ts',
      )

      expect(port).toContain(
        "export const ListUsersQueryToken = Symbol('ListUsersQuery')",
      )

      expect(port).toContain('PaginatedData<UserSummaryDTO>')

      const impl = await sandbox.read(
        'src/infra/queries/kysely/users/get-user.ts',
      )

      expect(impl).toContain(
        'export class KyselyGetUserQuery implements GetUserQuery',
      )

      expect(impl).toContain('UserNotFound | Error')

      const container = await sandbox.read(
        'src/main/container/users/queries.ts',
      )

      expect(container).toContain('container.register(GetUserQueryToken')
    })

    it('validates the query string, coercing its numbers', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(ROUTES)).toContain(
        'querystring: listUsersSchema',
      )

      const schema = await sandbox.read(
        'src/infra/zod/schemas/core/pagination.ts',
      )

      expect(schema).toContain(
        'page: z.coerce.number().int().min(1).default(1)',
      )
    })

    it('validates the route params and passes a plain one to the query', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(ROUTES)).toContain(
        'params: z.object({ userId: z.coerce.number().int().min(1) })',
      )

      expect(await sandbox.read(CONTROLLER)).toContain(
        'this.getUserQuery.execute(request.params.userId)',
      )
    })

    it('leaves a custom handler to be written by hand', async () => {
      // Arrange
      await sandbox.write(
        CONTROLLER_MANIFEST,
        `${await sandbox.read(CONTROLLER_MANIFEST)}
  - name: ping
    description: Answer that the users routes are up.
    method: GET
    route: /ping
    handler: custom
    responses:
      200:
        description: The routes are up.
`,
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(CONTROLLER)).toContain(
        'UsersController.ping is not implemented',
      )

      const presenter = await sandbox.read(
        'src/infra/fastify/presenters/users/users.ts',
      )

      expect(presenter).not.toContain('ping(')
      expect(await sandbox.read(ROUTES)).toContain(
        "app.get('/ping', controller.ping.bind(controller))",
      )
    })

    it('rejects a handler that is neither a use case nor a query', async () => {
      // Arrange
      await sandbox.replace(
        CONTROLLER_MANIFEST,
        'handler: GetUserQuery',
        'handler: Nope',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'handler Nope is not a use case or a query (or "custom")',
      )
    })

    it('rejects a param that the route does not have', async () => {
      // Arrange
      await sandbox.replace(
        CONTROLLER_MANIFEST,
        'route: /:userId',
        'route: /one',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('route has no :userId')
    })

    it('rejects a boolean in a query string', async () => {
      // Arrange
      const file = 'manifests/users/dtos/list-users.yaml'
      await sandbox.write(
        file,
        `${await sandbox.read(file)}fields:\n  - name: onlyActive\n    description: Only the active ones.\n    type: boolean\n`,
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('onlyActive is a boolean')
    })

    it('rejects a plain input when the request is more than one param', async () => {
      // Arrange
      await sandbox.replace(
        CONTROLLER_MANIFEST,
        '      params:\n        userId: id',
        '      params:\n        userId: id\n      query: ListUsersDTO',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'must be one route param and nothing else',
      )
    })

    it('rejects a query whose output is not declared', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/users/queries/get-user.yaml',
        'success: UserSummaryDTO',
        'success: Nope',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'output Nope is neither a dto nor a model',
      )
    })
  })

  describe('use case test skeleton', () => {
    it('builds the use case with a mock of each dependency', async () => {
      // Arrange
      const manifest = (await sandbox.read(USE_CASE_MANIFEST)).replace(
        'CreateUserUseCase',
        'RegisterUserUseCase',
      )

      await sandbox.write(
        'manifests/users/use-cases/register-user.yaml',
        manifest,
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const test = await sandbox.read(
        'tests/unit/modules/users/use-cases/register-user.test.ts',
      )

      expect(test).toContain(
        'const sut = new RegisterUserUseCase(usersRepositoryMock, passwordHasherMock)',
      )

      expect(test).toContain('createMock<PasswordHasher>()')
    })
  })

  describe('array fields', () => {
    const ORDER_DTO = 'manifests/orders/dtos/create-order.yaml'

    it('writes a list type and a zod array with its limits', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)

      // Act
      const type = await sandbox.read('src/modules/orders/dtos/create-order.ts')
      const schema = await sandbox.read(
        'src/infra/zod/schemas/orders/create-order.ts',
      )

      // Assert
      expect(type).toContain(
        'export type CreateOrderDTO = z.infer<typeof createOrderSchema>',
      )

      expect(schema).toContain(
        'tagIds: z.array(z.int().min(1)).max(10).default([])',
      )
    })

    it('takes the items from an enum too', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_DTO,
        '    type: id\n    max_items: 10',
        '    type: id\n    max_items: 10\n\n  - name: roles\n    description: Roles.\n    type: array\n    items:\n      type: user_role',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const schema = await sandbox.read(
        'src/infra/zod/schemas/orders/create-order.ts',
      )

      expect(schema).toContain('roles: z.array(z.enum(UserRole))')
    })

    it('rejects an array without items', async () => {
      // Arrange
      await sandbox.replace(ORDER_DTO, '    items:\n      type: id\n', '')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('an array needs items.type')
    })

    it('rejects items on a field that is not an array', async () => {
      // Arrange
      await sandbox.replace(
        ORDER_DTO,
        '    type: text\n',
        '    type: text\n    items:\n      type: integer\n',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('are for array')
    })

    it('rejects an array in a model', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/orders/models/tag.yaml',
        '    type: string\n',
        '    type: array\n',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('only valid in a DTO')
    })
  })

  describe('dto inheritance', () => {
    const SIGN_UP_MANIFEST = 'manifests/users/dtos/sign-up.yaml'
    const SIGN_UP_TYPE = 'src/modules/users/dtos/sign-up.ts'
    const SIGN_UP_SCHEMA = 'src/infra/zod/schemas/users/sign-up.ts'

    // The example app has no DTO that omits a field, so the tests add one.
    beforeEach(async () => {
      await sandbox.write(
        SIGN_UP_MANIFEST,
        `kind: dto
name: SignUpDTO
module: users
description: The data a person sends to sign up. They cannot pick their own role.
extends: CreateUserDTO
omit:
  - role
fields:
  - name: acceptedTerms
    description: Whether the person accepted the terms of use.
    type: boolean
`,
      )
    })

    it('types the DTO as what its schema infers', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)

      // Act
      const type = await sandbox.read(SIGN_UP_TYPE)

      // Assert
      expect(type).toContain(
        'export type SignUpDTO = z.infer<typeof signUpSchema>',
      )

      expect(type).not.toContain('password')
    })

    it('builds the schema on the one of the base', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)

      // Act
      const schema = await sandbox.read(SIGN_UP_SCHEMA)

      // Assert
      expect(schema).toContain('createUserSchema.omit({ role: true }).extend({')
      expect(schema).toContain('acceptedTerms: z.boolean()')
    })

    it('lets a rule changed in the base reach the child', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)
      await sandbox.replace(
        DTO_MANIFEST,
        '  - name: birthDate',
        '  - name: nickname\n    description: A nickname.\n    type: string\n    required: false\n\n  - name: birthDate',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const schema = await sandbox.read(SIGN_UP_SCHEMA)
      expect(schema).toContain('createUserSchema.omit({ role: true })')
      expect(schema).not.toContain('nickname')
    })

    it('lets a field of the child replace the inherited one', async () => {
      // Arrange
      await sandbox.replace(
        SIGN_UP_MANIFEST,
        'fields:\n',
        'fields:\n  - name: password\n    description: A longer password.\n    type: string\n    min_length: 12\n\n',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const schema = await sandbox.read(SIGN_UP_SCHEMA)
      expect(schema).toContain('password: z.string().min(12).max(255)')
    })

    it('needs a qualified omit when there are several bases', async () => {
      // Arrange
      await sandbox.replace(
        SIGN_UP_MANIFEST,
        'extends: CreateUserDTO',
        'extends: [CreateUserDTO, CreateUserDTO]',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('must be written <DTO>.role')
    })

    it('rejects an omit of a field the base does not have', async () => {
      // Arrange
      await sandbox.replace(SIGN_UP_MANIFEST, '  - role', '  - nope')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'omit nope: nope is not a field of CreateUserDTO',
      )
    })

    it('rejects an omit without extends', async () => {
      // Arrange
      await sandbox.replace(SIGN_UP_MANIFEST, 'extends: CreateUserDTO\n', '')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('`omit` needs `extends`')
    })

    it('rejects a base that is not a dto', async () => {
      // Arrange
      await sandbox.replace(
        SIGN_UP_MANIFEST,
        'extends: CreateUserDTO',
        'extends: Nope',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'extends Nope is not a declared dto',
      )
    })

    it('rejects a cycle of bases', async () => {
      // Arrange
      await sandbox.write(
        DTO_MANIFEST,
        `${await sandbox.read(DTO_MANIFEST)}`.replace(
          'fields:\n',
          'extends: SignUpDTO\nfields:\n',
        ),
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('makes an inheritance cycle')
    })
  })

  describe('methods', () => {
    const REPOSITORY = 'src/modules/orders/repositories/orders/index.ts'
    const PORT = 'src/modules/core/ports/password-hasher/index.ts'
    const REPOSITORY_MANIFEST = 'manifests/orders/repositories/orders.yaml'
    const PORT_MANIFEST = 'manifests/core/ports/password-hasher.yaml'

    it('writes input and output of a repository method', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(REPOSITORY)).toContain(
        'linkTags(input: LinkOrderTagsDTO): ResultAsync<void, TagNotFound | Error>',
      )
    })

    it('writes input and output of a port method', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await sandbox.read(PORT)).toContain(
        'hash(input: string): ResultAsync<string, Error>',
      )
    })

    it('takes a dto as input and lists the errors in the output', async () => {
      // Arrange
      await sandbox.replace(
        PORT_MANIFEST,
        '    input:\n      type: string\n    output:\n      success: string',
        '    input: CreateUserDTO\n    output:\n      success: string\n      errors:\n        - EmailAlreadyInUse',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const port = await sandbox.read(PORT)
      expect(port).toContain(
        'hash(input: CreateUserDTO): ResultAsync<string, EmailAlreadyInUse | Error>',
      )

      expect(port).toContain(
        "import type { EmailAlreadyInUse } from '@users/errors/email-already-in-use'",
      )
    })

    it('rejects the old params and returns keys', async () => {
      // Arrange
      await sandbox.replace(
        REPOSITORY_MANIFEST,
        '    input: LinkOrderTagsDTO\n    output:\n      success: void\n      errors:\n        - TagNotFound',
        '    params: []\n    returns: void',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toBeInstanceOf(ManifestError)
    })

    it('rejects an output that is neither a type nor a model', async () => {
      // Arrange
      await sandbox.replace(PORT_MANIFEST, 'success: string', 'success: Nope')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('"Nope"')
    })
  })

  describe('presenter', () => {
    const PRESENTER = 'src/infra/fastify/presenters/users/users.ts'
    const CONTROLLER_MANIFEST = 'manifests/users/controllers/users.yaml'

    it('matches the result and maps each error to a response', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const presenter = await sandbox.read(PRESENTER)
      expect(presenter).toContain('result.match(')
      expect(presenter).toContain('(value) => this.http.created(value),')
      expect(presenter).toContain('this.http.fromResultError(error, {')
      expect(presenter).toContain(
        'EmailAlreadyInUse: (error: EmailAlreadyInUse) =>',
      )

      expect(presenter).toContain('DEFAULT: () => this.http.serverError(),')
      expect(presenter).not.toContain('isOk')
    })

    it('builds the presenter from the request and the reply', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const presenter = await sandbox.read(PRESENTER)
      expect(presenter).toContain(
        'constructor(request: FastifyRequest, reply: FastifyReply) {',
      )

      expect(presenter).toContain(
        'this.http = new HttpResponseHelper(reply, request)',
      )

      const container = await sandbox.read(
        'src/main/container/users/presenters.ts',
      )

      expect(container).toContain(
        "container.register<PresenterFactory<UsersPresenter>>('UsersPresenter'",
      )

      const controller = await sandbox.read(
        'src/infra/fastify/controllers/users/users.ts',
      )

      expect(controller).toContain(
        'const presenter = this.makePresenter(request, reply)',
      )
    })

    it('rejects a status that has no response helper', async () => {
      // Arrange
      await sandbox.replace(CONTROLLER_MANIFEST, '      409:', '      418:')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('418')
    })
  })

  describe('unique', () => {
    const tableMigration = async (table: string) => {
      const files = await readdir(path.join(sandbox.root, 'migrations'))
      const file = files.find((name) =>
        name.endsWith(`create_table_${table}.ts`),
      )

      return sandbox.read(`migrations/${file}`)
    }

    it('makes one field unique with a constraint of the table', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const migration = await tableMigration('users')
      expect(migration).toContain(
        ".addUniqueConstraint('users_email_key', ['email'])",
      )

      expect(migration).not.toContain('.unique()')
    })

    it('makes a list of fields unique together', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        'fields: email',
        'fields: [name, email]',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await tableMigration('users')).toContain(
        ".addUniqueConstraint('users_name_email_key', ['name', 'email'])",
      )
    })

    it('accepts a relationship to one record', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/orders/models/order.yaml',
        'fields: code',
        'fields: [user, code]',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(await tableMigration('orders')).toContain(
        ".addUniqueConstraint('orders_user_id_code_key', ['user_id', 'code'])",
      )
    })

    it('rejects a name that is not a field', async () => {
      // Arrange
      await sandbox.replace(MODEL_MANIFEST, 'fields: email', 'fields: nope')

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'unique nope is not a field nor a relationship to one record',
      )
    })

    it('rejects a name listed twice', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        'fields: email',
        'fields: [email, email]',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow('unique lists a name twice')
    })

    it('maps the constraint to the error the model names', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const port = await sandbox.read(
        'src/modules/users/repositories/users/index.ts',
      )
      expect(port).toContain('extends BaseRepository<User, EmailAlreadyInUse>')
      const impl = await sandbox.read(
        'src/infra/repositories/kysely/users/users.ts',
      )
      expect(impl).toContain(
        "KyselyBaseRepository<User, 'users.users', EmailAlreadyInUse>",
      )

      expect(impl).toContain('users_email_key: () => new EmailAlreadyInUse()')
      expect(await tableMigration('users')).toContain("'users_email_key'")
    })

    it('uses the constraint name of a list of fields', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        'fields: email',
        'fields: [name, email]',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(
        await sandbox.read('src/infra/repositories/kysely/users/users.ts'),
      ).toContain('users_name_email_key: () => new EmailAlreadyInUse()')
    })

    it('leaves the map out when the model names no error', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        'unique:\n  fields: email\n  error: EmailAlreadyInUse',
        'unique: email',
      )

      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      const impl = await sandbox.read(
        'src/infra/repositories/kysely/users/users.ts',
      )
      expect(impl).not.toContain('uniqueErrors')
      expect(
        await sandbox.read('src/modules/users/repositories/users/index.ts'),
      ).toContain('extends BaseRepository<User>')
    })

    it('rejects an error that nobody declared', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        'error: EmailAlreadyInUse',
        'error: Nope',
      )

      // Act
      const validate = Generator.validate(sandbox.root)

      // Assert
      await expect(validate).rejects.toThrow(
        'unique: error Nope is not declared',
      )
    })

    it('does not ask for a migration when the model only names the error', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)
      await sandbox.replace(
        MODEL_MANIFEST,
        'unique:\n  fields: email\n  error: EmailAlreadyInUse',
        'unique: email',
      )

      // Act
      const plan = await Generator.plan(sandbox.root, options)

      // Assert
      expect(plan.migrations).toEqual([])
    })

    it('refuses to change it on an existing table', async () => {
      // Arrange
      await Generator.sync(sandbox.root, options)
      await sandbox.replace(
        MODEL_MANIFEST,
        'fields: email',
        'fields: [name, email]',
      )

      // Act
      const sync = Generator.sync(sandbox.root, options)

      // Assert
      await expect(sync).rejects.toThrow('unique changed')
    })
  })

  describe('get-references', () => {
    it('lists who extends a DTO', async () => {
      // Arrange
      // Act
      const users = await Generator.references(
        sandbox.root,
        'dto.core.PaginationDTO',
      )

      // Assert
      expect(users).toEqual(['dto.users.ListUsersDTO'])
    })

    it('lists the use cases, queries and controllers that use an error, sorted', async () => {
      // Arrange
      // Act
      const users = await Generator.references(
        sandbox.root,
        'error.users.UserNotFound',
      )

      // Assert
      expect(users).toEqual([
        'controller.orders.OrdersController',
        'controller.users.UsersController',
        'query.users.GetUserQuery',
        'use_case.orders.CreateOrderUseCase',
      ])
    })

    it('counts a custom field type, an enum and a relationship', async () => {
      // Arrange
      // Act
      const id = await Generator.references(
        sandbox.root,
        'custom_field_type.core.id',
      )

      const tag = await Generator.references(sandbox.root, 'model.orders.Tag')

      // Assert
      expect(id).toContain('dto.orders.CreateOrderDTO')
      expect(tag).toEqual(['model.orders.Order', 'model.orders.OrderTag'])
    })

    it('says so when the resource does not exist', async () => {
      // Arrange
      // Act
      const references = Generator.references(sandbox.root, 'dto.core.Nope')

      // Assert
      await expect(references).rejects.toThrow('dto.core.Nope not found')
    })
  })

  describe('the id type', () => {
    it('is a custom field type of the core module, used in a DTO and in a route', async () => {
      // Arrange
      // Act
      await Generator.sync(sandbox.root, options)

      // Assert
      expect(
        await sandbox.read('src/infra/zod/schemas/orders/create-order.ts'),
      ).toContain('userId: z.int().min(1)')

      expect(
        await sandbox.read('src/infra/fastify/routes/v1/users/users.routes.ts'),
      ).toContain('userId: z.coerce.number().int().min(1)')
    })
  })

  describe('migrations', () => {
    beforeEach(async () => {
      await Generator.sync(sandbox.root, options)
    })

    const later = { now: () => new Date('2026-02-01T00:00:00Z') }

    it('adds a column when an optional field is added to a model', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        '  - name: birthDate',
        '  - name: nickname\n    description: Name shown to others.\n    type: string\n    required: false\n\n  - name: birthDate',
      )

      // Act
      const plan = await Generator.sync(sandbox.root, later)

      // Assert
      expect(plan.migrations.map((step) => step.name)).toEqual([
        'update_table_users',
      ])

      const file = '20260201000000_update_table_users.ts'
      expect(await sandbox.read(`migrations/${file}`)).toContain(
        ".addColumn('nickname', 'varchar(255)'",
      )
    })

    it('rejects a new required column', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        '  - name: birthDate',
        '  - name: nickname\n    description: Name shown to others.\n    type: string\n\n  - name: birthDate',
      )

      // Act
      const sync = Generator.sync(sandbox.root, later)

      // Assert
      await expect(sync).rejects.toBeInstanceOf(MigrationError)
    })

    it('drops a column only with allowDestructive', async () => {
      // Arrange
      await sandbox.replace(
        MODEL_MANIFEST,
        '\n  - name: birthDate\n    description: Day the user was born.\n    type: date\n    required: false\n',
        '',
      )

      // Act
      const allowed = await Generator.plan(sandbox.root, {
        ...later,
        allowDestructive: true,
      })

      // Assert
      await expect(Generator.plan(sandbox.root, later)).rejects.toThrow(
        '--allow-destructive',
      )

      expect(allowed.migrations[0]?.up[0]).toContain("dropColumn('birth_date')")
    })

    it('adds a value to an enum type', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/users/enums/user-role.yaml',
        '    description: A regular user.',
        '    description: A regular user.\n\n  - name: GUEST\n    value: guest',
      )

      // Act
      const plan = await Generator.sync(sandbox.root, later)

      // Assert
      expect(plan.migrations.map((step) => step.name)).toEqual([
        'add_values_user_role',
      ])

      const file = '20260201000000_add_values_user_role.ts'
      expect(await sandbox.read(`migrations/${file}`)).toContain(
        "add value 'guest'",
      )
    })
  })
})
