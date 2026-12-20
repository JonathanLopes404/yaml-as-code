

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
