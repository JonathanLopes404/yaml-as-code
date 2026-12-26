import type { z } from 'zod'
import type { KINDS, NATIVE_TYPES } from './consts.ts'
import type { manifestSchema } from './schema.ts'

export type Kind = (typeof KINDS)[number]
export type NativeType = (typeof NATIVE_TYPES)[number]
export type Manifest = z.infer<typeof manifestSchema>
export type ManifestOf<K extends Kind> = Extract<Manifest, { kind: K }>
export type Model = ManifestOf<'model'>
export type Field = Model['fields'][number]
