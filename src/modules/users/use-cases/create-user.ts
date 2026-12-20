import type { PasswordHasher } from '@core/ports/password-hasher'
import { PasswordHasherToken } from '@core/ports/password-hasher'
import type { CreateUserDTO } from '@users/dtos/create-user'
import { User } from '@users/entities/user'
import type { EmailAlreadyInUse } from '@users/errors/email-already-in-use'
import type { UsersRepository } from '@users/repositories/users'
import { UsersRepositoryToken } from '@users/repositories/users'
import type { ResultAsync } from 'neverthrow'
import { inject, injectable } from 'tsyringe'

/** Creates a user with a hashed password. */
@injectable()
export class CreateUserUseCase {
  constructor(
    @inject(UsersRepositoryToken)
    private readonly usersRepository: UsersRepository,
    @inject(PasswordHasherToken)
    private readonly passwordHasher: PasswordHasher,
  ) {}

  execute(
    input: CreateUserDTO,
  ): ResultAsync<number, EmailAlreadyInUse | Error> {
    // The database refuses a duplicate e-mail: `save` returns EmailAlreadyInUse.
    return this.passwordHasher
      .hash(input.password)
      .andThen((passwordHash) =>
        this.usersRepository.save(
          User.create({
            name: input.name,
            email: input.email,
            passwordHash,
            role: input.role,
            birthDate: input.birthDate,
          }),
        ),
      )
      .map((user) => user.id as number)
  }
}
