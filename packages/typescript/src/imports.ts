import path from 'node:path'
import { LINE_WIDTH } from './consts.ts'
import type { Import } from './types.ts'

export class Imports {
  /** How `from` imports `to`, both relative to the project. */
  static specifier(from: string, to: string): string {
    const target = to.replace(/\.tsx?$/, '')
    const relative = path.posix
      .relative(path.posix.dirname(from), target)
      .replace(/\/index$/, '')

    return relative.startsWith('..') ? relative : `./${relative}`
  }

  static statement(from: string, names: string[], typeOnly: boolean): Import {
    return { from, names: [...names].sort(Imports.compare), typeOnly }
  }

  /** Packages first, then relative paths, `../` before `./`. */
  static sort(imports: Import[]): Import[] {
    const rank = (item: Import) => (item.from.startsWith('.') ? 1 : 0)

    return [...imports].sort(
      (first, second) =>
        rank(first) - rank(second) || Imports.compare(first.from, second.from),
    )
  }

  /** The line of code, broken in several when it passes the width. */
  static line({ from, names, typeOnly }: Import): string {
    const keyword = typeOnly ? 'import type' : 'import'
    const single = `${keyword} { ${names.join(', ')} } from '${from}'`

    if (single.length <= LINE_WIDTH || names.length === 1) {
      return single
    }

    const list = names.map((name) => `  ${name},`).join('\n')

    return `${keyword} {\n${list}\n} from '${from}'`
  }

  private static compare(first: string, second: string): number {
    if (first === second) {
      return 0
    }

    return first < second ? -1 : 1
  }
}
