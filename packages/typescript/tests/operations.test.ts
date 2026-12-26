import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sandbox } from '../../core/tests/sandbox.ts'

const SHOP = path.join(import.meta.dirname, 'fixtures/shop')
const SUMMARY = 'manifests/users/dtos/user-summary.yaml'
const ORDER_ITEM = 'manifests/orders/dtos/order-item.yaml'
const CREATE_ORDER = 'manifests/orders/dtos/create-order.yaml'
const USERS = 'manifests/users/repositories/users.yaml'
const LIST = 'manifests/users/queries/list-users.yaml'
const ERROR = 'manifests/orders/errors/order-code-already-in-use.yaml'

describe('check of dto, repository and query', () => {
  let sandbox: Sandbox

  beforeEach(async () => {
    sandbox = await Sandbox.create(SHOP)
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  it.each([
    [SUMMARY, 'birthDate]', 'nope]', '`nope` is not a field'],
    [SUMMARY, 'extends: CreateUserDTO\n', '', '`omit` needs `extends`'],
    [SUMMARY, 'name: id\n', 'name: email\n', '`email` is already in'],
    [CREATE_ORDER, 'type: uuid', 'type: date', 'simple'],
    [CREATE_ORDER, 'type: set', 'type: string', 'are for array and set'],
    [
      ORDER_ITEM,
      'fields:\n',
      'fields:\n  - name: order\n    description: O.\n    type: array\n    items:\n      type: CreateOrderDTO\n\n',
      'cycle of DTOs',
    ],
    [USERS, 'findByEmail', 'findAll', 'already in every repository'],
    [USERS, 'model: User', 'model: Role', 'is an enum'],
    [USERS, 'name: ids', 'name: role', 'parameter'],
    [USERS, 'type: [integer]', 'type: [void]', 'cannot be void'],
    [USERS, 'type: [User]', 'type: [void]', 'void'],
    [LIST, 'type: UserSummaryDTO', 'type: void', 'void has no pages'],
    [ERROR, 'type: OrderStatus', 'type: string', 'has another type'],
    [ERROR, 'type: date\n    required: false', 'type: date', 'has no `since`'],
  ])('refuses in %s `%s` as `%s`', async (file, from, to, message) => {
    // Arrange
    await sandbox.replace(file, from, to)

    // Act
    const check = sandbox.project.check()

    // Assert
    await expect(check).rejects.toThrow(message)
  })

  it('asks for the kind when a name means two resources', async () => {
    // Arrange: a dto named as the model.
    await sandbox.replace(SUMMARY, 'UserSummaryDTO', 'User')

    // Act
    const check = sandbox.project.check()

    // Assert
    await expect(check).rejects.toThrow(
      '`User` is ambiguous: write `model.User` or `dto.User`',
    )
  })

  it('writes no implementation without a database', async () => {
    // Arrange
    // Act
    await sandbox.project.sync()

    // Assert
    const port = 'src/modules/users/repositories/users/index.ts'
    expect(await sandbox.exists(port)).toBe(true)
    expect(await sandbox.exists('src/infra/repositories')).toBe(false)
    expect(await sandbox.exists('src/infra/queries')).toBe(false)
  })
})
