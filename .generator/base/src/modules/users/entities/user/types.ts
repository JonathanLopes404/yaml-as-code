import type { UserRole } from '@users/enums/user-role'

export interface UserProps {
  id?: number
  /** Full name. */
  name: string
  /** E-mail, used to sign in. */
  email: string
  /** Hash of the password. The password itself is never stored. */
  passwordHash: string
  /** What the user is allowed to do. */
  role: UserRole
  /** Day the user was born. */
  birthDate: Date | null
  createdAt?: Date
  updatedAt?: Date
}

/** What it takes to create a User: the database fills in the rest. */
export type NewUserProps = Omit<
  UserProps,
  'id' | 'createdAt' | 'updatedAt'
>
