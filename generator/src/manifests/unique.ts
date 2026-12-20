import type { ManifestOf } from './types'

/** Reads the `unique` of a model, whichever way it is written. */
export class Unique {
  /** The fields and relationships that are unique together. */
  static names(model: ManifestOf<'model'>): string[] {
    const { unique } = model

    if (unique === undefined) {
      return []
    }

    const fields =
      typeof unique === 'object' && !Array.isArray(unique)
        ? unique.fields
        : unique

    return [fields].flat()
  }

  /** The error to return when the database refuses a duplicate, if declared. */
  static error(model: ManifestOf<'model'>): string | undefined {
    const { unique } = model

    return typeof unique === 'object' && !Array.isArray(unique)
      ? unique.error
      : undefined
  }
}
