import { User } from '@users/entities/user'
import type { Insertable, Selectable } from 'kysely'
import type { UsersTable } from '@/infra/kysely/types/users'
import type { BaseMapper } from '@/infra/repositories/kysely/base.mapper'

export class UsersMapper implements BaseMapper<User, UsersTable> {
  toDomain(row: Selectable<UsersTable>): User {
    return User.restore({
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.passwordHash,
      role: row.role,
      birthDate: row.birthDate,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })
  }

  toPersistence(entity: User): Insertable<UsersTable> {
    return {
      name: entity.name,
      email: entity.email,
      passwordHash: entity.passwordHash,
      role: entity.role,
      birthDate: entity.birthDate,
    }
  }
}
