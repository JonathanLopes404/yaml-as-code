import type { UserRole } from '@users/enums/user-role'
import type { NewUserProps, UserProps } from './types'

export * from './types'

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
