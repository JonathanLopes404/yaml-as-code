import { KINDS } from '../spec/consts.ts'
import type { Kind } from '../spec/types.ts'

export interface Reference {
  kind?: Kind
  module: string
  name: string
}

export class References {
  /**
   * `[kind.][module[.submodule].]Name`. Without a module, the reference is to
   * the module of the manifest that writes it.
   */
  static parse(text: string, currentModule: string): Reference {
    const parts = text.split('.')
    const first = parts[0] as Kind
    const kind =
      parts.length > 1 && KINDS.includes(first) ? (parts.shift() as Kind) : null

    const name = parts.pop() ?? ''

    return {
      ...(kind && { kind }),
      module: parts.join('.') || currentModule,
      name,
    }
  }
}
