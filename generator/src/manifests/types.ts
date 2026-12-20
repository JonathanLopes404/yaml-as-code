import type { z } from 'zod'
import type { manifestSchema } from './schema'

export type Manifest = z.infer<typeof manifestSchema>
export type ManifestOf<K extends Manifest['kind']> = Extract<
  Manifest,
  { kind: K }
>

/** A manifest and the file it was read from. */
export interface Resource {
  /** Stable id used in the state file: `<kind>/<module>/<name>`. */
  key: string
  file: string
  manifest: Manifest
  /** Raw text of the file; part of what changes the generated code. */
  source: string
}
