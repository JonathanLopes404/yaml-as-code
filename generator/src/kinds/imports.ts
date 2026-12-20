const WIDTH = 80

interface Entry {
  values: Set<string>
  types: Set<string>
}

/** Collects the imports of one generated file and prints them sorted. */
export class ImportSet {
  private readonly entries = new Map<string, Entry>()
  private readonly sideEffects = new Set<string>()
  private readonly defaults = new Map<string, string>()

  value(from: string, ...names: string[]): this {
    this.entry(from).values = new Set([...this.entry(from).values, ...names])

    return this
  }

  type(from: string, ...names: string[]): this {
    this.entry(from).types = new Set([...this.entry(from).types, ...names])

    return this
  }

  /** `import name from 'path'`: the default export of a module. */
  default(from: string, name: string): this {
    this.defaults.set(from, name)

    return this
  }

  sideEffect(from: string): this {
    this.sideEffects.add(from)

    return this
  }

  render(): string {
    const lines = [...this.sideEffects].sort().map((from) => `import '${from}'`)
    const modules = [
      ...new Set([...this.entries.keys(), ...this.defaults.keys()]),
    ].sort(ImportSet.compare)

    for (const from of modules) {
      const defaultName = this.defaults.get(from)

      if (defaultName) {
        lines.push(`import ${defaultName} from '${from}'`)
      }

      const { values, types } = this.entry(from)

      // The same order Biome gives: `import type` before `import` of a module.
      if (types.size > 0) {
        lines.push(ImportSet.line('import type', types, from))
      }

      if (values.size > 0) {
        lines.push(ImportSet.line('import', values, from))
      }
    }

    return lines.join('\n')
  }

  private entry(from: string): Entry {
    const found = this.entries.get(from)

    if (found) {
      return found
    }

    const created = { values: new Set<string>(), types: new Set<string>() }
    this.entries.set(from, created)

    return created
  }

  /** Packages first, then the `@/` alias. */
  private static compare(first: string, second: string): number {
    const rank = (from: string) => {
      if (from.startsWith('.')) {
        return 2
      }

      return from.startsWith('@/') ? 1 : 0
    }

    return rank(first) - rank(second) || first.localeCompare(second)
  }

  private static line(keyword: string, names: Set<string>, from: string) {
    const sorted = [...names].sort((first, second) =>
      first.localeCompare(second),
    )

    const single = `${keyword} { ${sorted.join(', ')} } from '${from}'`

    // A single name stays on one line, however long the path is.
    if (single.length <= WIDTH || sorted.length === 1) {
      return single
    }

    return `${keyword} {\n${sorted.map((name) => `  ${name},`).join('\n')}\n} from '${from}'`
  }
}
