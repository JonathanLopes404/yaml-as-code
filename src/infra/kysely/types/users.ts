// @generated. Do not edit; change the manifests in manifests/ instead.
import type { UserRole } from '@users/enums/user-role'
import type { BaseTable } from '@/infra/kysely/types/base'

export interface UsersTable extends BaseTable {
  name: string
  email: string
  passwordHash: string
  role: UserRole
  birthDate: Date | null
}

export interface UsersDatabase {
  users: UsersTable
}
