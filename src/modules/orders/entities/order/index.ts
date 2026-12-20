import type { NewOrderProps, OrderProps } from './types'

export * from './types'

/** A purchase made by a user. */
export class Order {
  private constructor(private readonly props: OrderProps) {}

  /** A new Order: no id yet. */
  static create(props: NewOrderProps): Order {
    return new Order(props)
  }

  /** Rebuilds a Order from what the database holds. */
  static restore(props: OrderProps): Order {
    return new Order(props)
  }

  get id(): number | undefined {
    return this.props.id
  }

  get code(): string {
    return this.props.code
  }

  get total(): string {
    return this.props.total
  }

  get note(): string | null {
    return this.props.note
  }

  get userId(): number {
    return this.props.userId
  }

  get createdAt(): Date | undefined {
    return this.props.createdAt
  }

  get updatedAt(): Date | undefined {
    return this.props.updatedAt
  }
}
