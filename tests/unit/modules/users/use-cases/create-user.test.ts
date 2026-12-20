import type { PasswordHasher } from '@core/ports/password-hasher'
import { createMock } from '@tests/helpers/create-mock'
import { User } from '@users/entities/user'
import { UserRole } from '@users/enums/user-role'
import { EmailAlreadyInUse } from '@users/errors/email-already-in-use'
import type { UsersRepository } from '@users/repositories/users'
import { CreateUserUseCase } from '@users/use-cases/create-user'
import { errAsync, okAsync } from 'neverthrow'
import { describe, expect, it, vi } from 'vitest'

const input = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'correct horse',
  role: UserRole.MEMBER,
  birthDate: null,
}

function makeSut() {
  const usersRepositoryMock = createMock<UsersRepository>()
  const passwordHasherMock = createMock<PasswordHasher>()
  vi.mocked(usersRepositoryMock.save).mockImplementation((user) =>
    okAsync(
      User.restore({
        id: 7,
        name: user.name,
        email: user.email,
        passwordHash: user.passwordHash,
        role: user.role,
        birthDate: user.birthDate,
      }),
    ),
  )

  vi.mocked(passwordHasherMock.hash).mockReturnValue(okAsync('hashed'))
  const sut = new CreateUserUseCase(usersRepositoryMock, passwordHasherMock)

  return { sut, usersRepositoryMock, passwordHasherMock }
}

/** The user the use case handed to `save`. */
function savedUser(usersRepositoryMock: UsersRepository): User {
  return vi.mocked(usersRepositoryMock.save).mock.calls[0]?.[0] as User
}

describe('CreateUserUseCase', () => {
  describe('execute', () => {
    it('saves the user with a hashed password and returns its id', async () => {
      // Arrange
      const { sut, usersRepositoryMock, passwordHasherMock } = makeSut()

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrap()).toBe(7)
      expect(passwordHasherMock.hash).toHaveBeenCalledWith('correct horse')
      const saved = savedUser(usersRepositoryMock)
      expect(saved.passwordHash).toBe('hashed')
      expect(saved.email).toBe('ada@example.com')
    })

    it('keeps the role that was asked for', async () => {
      // Arrange
      const { sut, usersRepositoryMock } = makeSut()

      // Act
      await sut.execute({ ...input, role: UserRole.ADMIN })

      // Assert
      expect(savedUser(usersRepositoryMock).role).toBe(UserRole.ADMIN)
    })

    it('fails with EmailAlreadyInUse when the repository refuses the e-mail', async () => {
      // Arrange
      const { sut, usersRepositoryMock } = makeSut()
      vi.mocked(usersRepositoryMock.save).mockReturnValue(
        errAsync(new EmailAlreadyInUse()),
      )

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrapErr()).toBeInstanceOf(EmailAlreadyInUse)
    })

    it('passes on a failure of the repository', async () => {
      // Arrange
      const { sut, usersRepositoryMock } = makeSut()
      vi.mocked(usersRepositoryMock.save).mockReturnValue(
        errAsync(new Error('db down')),
      )

      // Act
      const result = await sut.execute(input)

      // Assert
      expect(result._unsafeUnwrapErr().message).toBe('db down')
    })
  })
})
