import { LINE_WIDTH } from './consts.ts'
import type { Parameter } from './types.ts'

export class Signatures {
  /** `  name(a: A): R`, with one parameter per line when it is too long. */
  static of(
    name: string,
    parameters: Parameter[],
    returns: string,
    opening = '',
  ): string {
    const list = parameters.map((item) => `${item.name}: ${item.type}`)
    const single = `  ${name}(${list.join(', ')}): ${returns}${opening}`

    if (single.length <= LINE_WIDTH || list.length === 0) {
      return single
    }

    const lines = list.map((item) => `    ${item},`).join('\n')

    return `  ${name}(\n${lines}\n  ): ${returns}${opening}`
  }
}
