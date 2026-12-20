import type { BaseRepository } from '@core/repositories/base'
import type { User } from '@users/entities/user'
import type { EmailAlreadyInUse } from '@users/errors/email-already-in-use'

export const UsersRepositoryToken = Symbol('UsersRepository')

/** Persistence of users. */
export interface UsersRepository
  extends BaseRepository<User, EmailAlreadyInUse> {}
