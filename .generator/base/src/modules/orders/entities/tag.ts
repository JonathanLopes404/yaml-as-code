

export interface TagProps {
  id?: number
  /** The text of the label. */
  label: string
  createdAt?: Date
  updatedAt?: Date
}

/** What it takes to create a Tag: the database fills in the rest. */
export type NewTagProps = Omit<
  TagProps,
  'id' | 'createdAt' | 'updatedAt'
>

/** A label that can be put on many orders, such as "gift" or "urgent". */
export class Tag {
  private constructor(private readonly props: TagProps) {}

  /** A new Tag: no id yet. */
  static create(props: NewTagProps): Tag {
    return new Tag(props)
  }

  /** Rebuilds a Tag from what the database holds. */
  static restore(props: TagProps): Tag {
    return new Tag(props)
  }

  get id(): number | undefined {
    return this.props.id
  }

  get label(): string {
    return this.props.label
  }

  get createdAt(): Date | undefined {
    return this.props.createdAt
  }

  get updatedAt(): Date | undefined {
    return this.props.updatedAt
  }
}
