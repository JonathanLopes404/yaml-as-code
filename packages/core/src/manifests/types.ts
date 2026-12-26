import type { Kind, Manifest, NativeType } from '../spec/types.ts'
import type { Diagnostic } from '../types.ts'

export interface Resource {
  /** `<kind>.<module>.<name>`, the full form of a reference. */
  id: string
  kind: Kind
  module: string
  name: string
  manifest: Manifest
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
