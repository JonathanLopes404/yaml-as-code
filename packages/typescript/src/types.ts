import type { Resource } from '@yaml-as-code/core'

/** One `import` statement, as the templates get it. */
export interface Import {
  from: string
  /** Sorted; `Status as CompaniesStatus` when two names clash. */
  names: string[]
  typeOnly: boolean
}

/** A property of an entity. */
export interface Property {
  name: string
  description: string
  type: string
  nullable: boolean
  primaryKey: boolean
  /** A value for the generated tests, as TypeScript source. */
  sample: string
  /** The enum the type names, when it is one. */
  enumResource?: Resource
  default?: Default
}

/** What `create` fills a property with. */
export interface Default {
  expression: string
  /** The matcher that checks it, for the generated tests. */
  assertion: string
}
