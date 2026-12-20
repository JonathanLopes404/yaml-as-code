import type { UserRole } from '@/modules/users/enums/user-role'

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

/** A person who can sign in. */
export class User {
  private constructor(private readonly props: UserProps) {}

  /** A new User: no id yet. */
  static create(props: NewUserProps): User {
    return new User(props)
  }

  /** Rebuilds a User from what the database holds. */
  static restore(props: UserProps): User {
    return new User(props)
  }

  get id(): number | undefined {
    return this.props.id
  }

  get name(): string {
    return this.props.name
  }

  get email(): string {
    return this.props.email
  }

  get passwordHash(): string {
    return this.props.passwordHash
  }

  get role(): UserRole {
    return this.props.role
  }

  get birthDate(): Date | null {
    return this.props.birthDate
  }

  get createdAt(): Date | undefined {
    return this.props.createdAt
  }

  get updatedAt(): Date | undefined {
    return this.props.updatedAt
  }
}
