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

export interface Parameter {
  name: string
  type: string
}

/** A method of a port, as the templates get it. */
export interface Operation {
  name: string
  description: string
  parameters: Parameter[]
  returns: string
}

/** The limits of a value, as a field or a `custom_field_type` writes them. */
export interface Rules {
  length?: number | undefined
  min_length?: number | undefined
  max_length?: number | undefined
  regex?: string | undefined
  min?: number | undefined
  max?: number | undefined
}

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'

export interface PackageJson {
  packageManager?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
}
