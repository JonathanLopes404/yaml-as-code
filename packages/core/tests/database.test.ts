import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { COMPANY, Sandbox } from './sandbox.ts'

const USER_FILE = 'manifests/users/models/user.yaml'
const USER = await readFile(
  path.join(COMPANY, 'users/models/user.yaml'),
  'utf8',
)

describe('database', () => {
  let sandbox: Sandbox

  async function migrate() {
    await sandbox.write(
      'yac.yaml',
      'spec: v1\nlanguage: typescript\ndatabase: postgres\n',
    )
  }

  beforeEach(async () => {
    sandbox = await Sandbox.create()
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  it('generates nothing without `database`', async () => {
    // Arrange
    // Act
    const plan = await sandbox.project.sync()

    // Assert
    expect(plan.database).toBeUndefined()
    expect(await sandbox.exists('src/infra/kysely/types/index.ts')).toBe(false)
  })

  it('does not create the tables again when turned back on', async () => {
    // Arrange
    await migrate()
    await sandbox.project.sync()
    await sandbox.write('yac.yaml', 'spec: v1\nlanguage: typescript\n')
    await sandbox.project.sync()

    // Act
    await migrate()
    const plan = await sandbox.project.plan()

    // Assert
    expect(plan.database).toBeUndefined()
    expect(plan.hasChanges).toBe(true)
  })

  it.each([
    ['unique:\n  - fields: nope', 'is not a field'],
    ['unique:\n  - fields: name\n  - fields: name', 'is repeated'],
    ['extends: User', 'extends makes a cycle'],
    ['extends: Nope', 'Nope'],
    [
      '  - name: friends\n    description: F.\n    type: has\n    model: [User]',
      'many to many',
    ],
    [
      '  - name: f\n    description: F.\n    type: belongs_to\n    model: [Company]',
      'only `has` takes a list',
    ],
  ])('refuses `%s`', async (addition, message) => {
    // Arrange
    await sandbox.write(USER_FILE, `${USER}${addition}\n`)

    // Act
    const check = sandbox.project.check()

    // Assert
    await expect(check).rejects.toThrow(message)
  })

  it.each([
    ['integer', 'sample', 'must be an integer'],
    ['datetime', 'today', 'only be `now`'],
    ['uuid', 'x', 'takes no default'],
    ['UserRole', 'NOPE', 'name of a value'],
  ])('refuses a %s with default %s', async (type, value, message) => {
    // Arrange
    await sandbox.write(
      USER_FILE,
      USER.replace(
        'relationships:',
        `  - name: extra\n    description: E.\n    type: ${type}\n    default: ${value}\nrelationships:`,
      ),
    )

    // Act
    const check = sandbox.project.check()

    // Assert
    await expect(check).rejects.toThrow(message)
  })

  it('has `has` with one model work as `belongs_to`', async () => {
    // Arrange
    await sandbox.write(
      USER_FILE,
      USER.replace('type: belongs_to', 'type: has'),
    )

    // Act
    await sandbox.project.sync()

    // Assert
    const types = await sandbox.read('src/modules/users/entities/user/types.ts')
    expect(types).toContain('companyId: number')
    expect(
      await sandbox.project.references('model.companies.Company'),
    ).toContain('model.users.User')
  })

  it('refuses a new required column without a default', async () => {
    // Arrange
    await migrate()
    await sandbox.project.sync()
    await sandbox.write(
      USER_FILE,
      USER.replace(
        'relationships:',
        '  - name: extra\n    description: E.\n    type: string\nrelationships:',
      ),
    )

    // Act
    const sync = sandbox.project.sync()

    // Assert
    await expect(sync).rejects.toThrow('new required column without a default')
    expect(await sandbox.read(USER_FILE)).toContain('extra')
    const plan = await sandbox.project.plan()
    expect(plan.database?.migrations).toHaveLength(1)
  })
})
