import type { Transaction } from '@core/ports/transaction'
import { Order } from '@orders/entities/order'
import { OrderCodeAlreadyInUse } from '@orders/errors/order-code-already-in-use'
import { TagNotFound } from '@orders/errors/tag-not-found'
import type { OrdersRepository } from '@orders/repositories/orders'
import { CreateOrderUseCase } from '@orders/use-cases/create-order'
import { createMock } from '@tests/helpers/create-mock'
import { User } from '@users/entities/user'
import { UserRole } from '@users/enums/user-role'
import { UserNotFound } from '@users/errors/user-not-found'
import type { UsersRepository } from '@users/repositories/users'
import { errAsync, okAsync } from 'neverthrow'
import { describe, expect, it, vi } from 'vitest'

const input = {
  code: 'ORD-00000001',
  total: '19.90',
  note: null,
  userId: 3,
  tagIds: [1, 2],
}

const placed = (order: Order) =>
  Order.restore({
    id: 7,
    code: order.code,
    total: order.total,
    note: order.note,
    userId: order.userId,
  })

function makeSut() {
  const ordersRepositoryMock = createMock<OrdersRepository>()
  const usersRepositoryMock = createMock<UsersRepository>()
  vi.mocked(usersRepositoryMock.findById).mockReturnValue(
    okAsync(
      User.restore({
        id: 3,
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        passwordHash: 'hash',
        role: UserRole.MEMBER,
        birthDate: null,
      }),
    ),
  )

  vi.mocked(ordersRepositoryMock.save).mockImplementation((order) =>
    okAsync(placed(order)),
  )

  vi.mocked(ordersRepositoryMock.linkTags).mockReturnValue(okAsync(undefined))

  // A transaction that only runs what it is given: its rollback is tested
  // against a real database.
  const transactionMock = createMock<Transaction>()
  vi.mocked(transactionMock.execute).mockImplementation((callback) =>
    callback(),
  )

  const sut = new CreateOrderUseCase(
    ordersRepositoryMock,
    usersRepositoryMock,
    transactionMock,
  )

  return { sut, ordersRepositoryMock, usersRepositoryMock, transactionMock }
}

describe('CreateOrderUseCase', () => {
  describe('execute', () => {
    it('saves the order, links its tags and returns its id', async () => {
      // Arrange
      const { sut, ordersRepositoryMock } = makeSut()

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrap()).toBe(7)
      expect(ordersRepositoryMock.linkTags).toHaveBeenCalledWith({
        orderId: 7,
        tagIds: [1, 2],
      })
    })

    it('fails with UserNotFound and saves nothing', async () => {
      // Arrange
      const { sut, ordersRepositoryMock, usersRepositoryMock } = makeSut()
      vi.mocked(usersRepositoryMock.findById).mockReturnValue(okAsync(null))

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrapErr()).toBeInstanceOf(UserNotFound)
      expect(ordersRepositoryMock.save).not.toHaveBeenCalled()
    })

    it('fails with OrderCodeAlreadyInUse and links no tags', async () => {
      // Arrange
      const { sut, ordersRepositoryMock } = makeSut()
      vi.mocked(ordersRepositoryMock.save).mockReturnValue(
        errAsync(new OrderCodeAlreadyInUse()),
      )

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrapErr()).toBeInstanceOf(OrderCodeAlreadyInUse)
      expect(ordersRepositoryMock.linkTags).not.toHaveBeenCalled()
    })

    it('fails with TagNotFound when a tag does not exist', async () => {
      // Arrange
      const { sut, ordersRepositoryMock } = makeSut()
      vi.mocked(ordersRepositoryMock.linkTags).mockReturnValue(
        errAsync(new TagNotFound()),
      )

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrapErr()).toBeInstanceOf(TagNotFound)
    })

    it('saves the order and links its tags in one transaction', async () => {
      // Arrange
      const { sut, transactionMock } = makeSut()

      // Act
      await sut.execute(input)

      // Assert
      expect(transactionMock.execute).toHaveBeenCalledTimes(1)
    })
  })
})
