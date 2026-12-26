import type { Kind, Manifest, NativeType } from '../spec/types.ts'
import type { Diagnostic } from '../types.ts'

export interface Resource {
  /** `<kind>.<module>.<name>`, the full form of a reference. */
  id: string
  kind: Kind
  module: string
  name: string
  /** For a model or a DTO with `extends`, it already holds what it inherits. */
  manifest: Manifest
  /** The id of the model or DTO it extends. */
  base?: string
  /** The file it was read from, relative to the project. */
  file: string
  /** The line of a property of the manifest, for error messages. */
  lineOf: (path: PropertyKey[]) => number | undefined
}

/** A manifest that did not pass: references to it must not fail twice. */
export interface Loaded {
  resources: Resource[]
  broken: Set<string>
  diagnostics: Diagnostic[]
}

/** What the `type` of a field means. */
export type FieldType =
  | { form: 'native'; type: NativeType }
  | { form: 'custom'; type: NativeType; resource: Resource }
  | { form: 'enum'; resource: Resource }

/** The limits on a value. */
export interface ValueRules {
  length?: number
  min_length?: number
  max_length?: number
  regex?: string
  min?: number
  max?: number
}

/** A relationship that adds a column to its model. */
export interface ToOne {
  /** Its position in `relationships`, for error messages. */
  index: number
  name: string
  description: string
  model: string
  required: boolean
}

/** A many to many relationship. */
export interface ToMany {
  index: number
  name: string
  model: string
}
