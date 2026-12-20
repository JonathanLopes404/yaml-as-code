import type { PasswordHasher } from '@core/ports/password-hasher'
import { createMock } from '@tests/helpers/create-mock'
import type { UsersRepository } from '@users/repositories/users'
import { CreateUserUseCase } from '@users/use-cases/create-user'
import { describe, expect, it } from 'vitest'

function makeSut() {
  const usersRepositoryMock = createMock<UsersRepository>()
  const passwordHasherMock = createMock<PasswordHasher>()
  const sut = new CreateUserUseCase(usersRepositoryMock, passwordHasherMock)

  return { sut, usersRepositoryMock, passwordHasherMock }
}

describe('CreateUserUseCase', () => {
  describe('execute', () => {
    it('is built with its dependencies', () => {
      // Arrange
      const { sut } = makeSut()

      // Act
      // Assert
      expect(sut).toBeInstanceOf(CreateUserUseCase)
    })

    it.todo('write the cases of CreateUserUseCase')
  })
})
