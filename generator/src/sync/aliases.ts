import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Graph } from '../manifests/graph'
import type { ConfigEdit } from './types'

/** The import alias of each module: `src/modules/users` is `@users/*`. */
export class Aliases {
  /** The root modules, sorted: `fiscal.nfe` belongs to `fiscal`. */
  static modules(graph: Graph): string[] {
    const roots = graph.resources.map(
      (resource) => resource.manifest.module.split('.')[0] ?? '',
    )

    return [...new Set(roots)].sort((first, second) =>
      first.localeCompare(second),
    )
  }

  /** The edits that add the missing aliases to `tsconfig.json` and `vitest.config.ts`. */
  static async plan(root: string, modules: string[]): Promise<ConfigEdit[]> {
    const edits = await Promise.all([
      Aliases.edit(root, 'tsconfig.json', modules, {
        open: /"paths"\s*:\s*\{/,
        present: (module) => new RegExp(`"@${module}/\\*"`),
        line: (module) => `"@${module}/*": ["./src/modules/${module}/*"],`,
      }),
      Aliases.edit(root, 'vitest.config.ts', modules, {
        open: /alias\s*=\s*\{/,
        present: (module) => new RegExp(`['"]@${module}['"]\\s*:`),
        line: (module) =>
          `'@${module}': path.resolve(import.meta.dirname, 'src/modules/${module}'),`,
      }),
    ])

    return edits.filter((edit) => edit !== undefined)
  }

  private static async edit(
    root: string,
    file: string,
    modules: string[],
    rule: {
      open: RegExp
      present: (module: string) => RegExp
      line: (module: string) => string
    },
  ): Promise<ConfigEdit | undefined> {
    if (!existsSync(path.join(root, file))) {
      return undefined
    }

    const original = await readFile(path.join(root, file), 'utf8')
    let text = original

    for (const module of modules) {
      if (!rule.present(module).test(text)) {
        text = Aliases.insert(text, rule.open, rule.line(module)) ?? text
      }
    }

    return text === original ? undefined : { path: file, content: text }
  }

  /** Puts `line` before the `}` that closes the object opened by `open`. */
  private static insert(
    text: string,
    open: RegExp,
    line: string,
  ): string | undefined {
    const start = text.search(open)

    if (start === -1) {
      return undefined
    }

    let depth = 0

    for (let index = text.indexOf('{', start); index < text.length; index++) {
      if (text[index] === '{') {
        depth++
      } else if (text[index] === '}') {
        depth--

        if (depth === 0) {
          const body = text.slice(0, index).trimEnd()
          const comma = body.endsWith(',') || body.endsWith('{') ? '' : ','

          return `${body}${comma}\n${line}\n${text.slice(index)}`
        }
      }
    }

    return undefined
  }
}
