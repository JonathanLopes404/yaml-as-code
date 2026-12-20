

export interface OrderProps {
  id?: number
  /** Public code of the order, such as the one on the receipt. */
  code: string
  /** Total of the order, with two decimal places. */
  total: string
  /** What the user asked to be known about the order. */
  note: string | null
  /** The user it belongs to. */
  userId: number
  createdAt?: Date
  updatedAt?: Date
}

/** What it takes to create a Order: the database fills in the rest. */
export type NewOrderProps = Omit<
  OrderProps,
  'id' | 'createdAt' | 'updatedAt'
>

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
