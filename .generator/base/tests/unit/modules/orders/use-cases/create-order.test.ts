import type { Transaction } from '@core/ports/transaction'
import type { OrdersRepository } from '@orders/repositories/orders'
import { CreateOrderUseCase } from '@orders/use-cases/create-order'
import { createMock } from '@tests/helpers/create-mock'
import type { UsersRepository } from '@users/repositories/users'
import { describe, expect, it } from 'vitest'

function makeSut() {
  const ordersRepositoryMock = createMock<OrdersRepository>()
  const usersRepositoryMock = createMock<UsersRepository>()
  const transactionMock = createMock<Transaction>()
  const sut = new CreateOrderUseCase(
    ordersRepositoryMock,
    usersRepositoryMock,
    transactionMock,
  )

  return { sut, ordersRepositoryMock, usersRepositoryMock, transactionMock }
}

describe('CreateOrderUseCase', () => {
  describe('execute', () => {
    it('is built with its dependencies', () => {
      // Arrange
      const { sut } = makeSut()

      // Act
      // Assert
      expect(sut).toBeInstanceOf(CreateOrderUseCase)
    })

    it.todo('write the cases of CreateOrderUseCase')
  })
})
