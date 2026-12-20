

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
