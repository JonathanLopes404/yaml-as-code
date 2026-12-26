import { type ContextInput, Naming, type Resource } from '@yaml-as-code/core'
import { TYPES } from './consts.ts'
import { Contexts } from './contexts.ts'
import { Imports } from './imports.ts'
import type { Import } from './types.ts'

const TEMPLATE_OF = {
  model: 'model/entity',
  enum: 'enum/enum',
  error: 'error/error',
  dto: 'dto/dto',
  repository: 'repository/port',
  query: 'query/port',
}

/** The names a file uses, and the imports they need. */
export class TypeNames {
  private readonly used: Set<string>
  private readonly locals = new Map<string, string>()
  private readonly imports: Import[] = []

  constructor(
    private readonly input: ContextInput,
    private readonly file: string,
    taken: string[],
  ) {
    this.used = new Set(taken)
  }

  /** Imports `name` from `from`, under a name that is free in the file. */
  from(
    from: string,
    name: string,
    typeOnly: boolean,
    module = this.input.resource.module,
  ): string {
    const key = `${from} ${name}`
    let local = this.locals.get(key)

    if (!local) {
      local = Contexts.freeName({ name, module }, this.used)
      this.used.add(local)
      this.locals.set(key, local)
      const written = local === name ? name : `${name} as ${local}`
      this.imports.push(Imports.statement(from, [written], typeOnly))
    }

    return local
  }

  /** `name` is already imported by the file. */
  declare(from: string, name: string): void {
    this.used.add(name)
    this.locals.set(`${from} ${name}`, name)
  }

  resource(target: Resource, typeOnly = true): string {
    const template = TEMPLATE_OF[target.kind as keyof typeof TEMPLATE_OF]
    const path = this.input.pathOf(template, target)
    const from = Imports.specifier(this.file, path)

    return this.from(from, target.name, typeOnly, target.module)
  }

  /** The TypeScript type a `type` of the manifest stands for. */
  type(text: string): string {
    if (text === 'void') {
      return 'void'
    }

    const found = this.input.graph.lookup(this.input.resource, text, [
      'model',
      'dto',
      'enum',
      'custom_field_type',
    ])

    if (!found) {
      return TYPES[text as keyof typeof TYPES].type
    }

    return found.manifest.kind === 'custom_field_type'
      ? TYPES[found.manifest.type].type
      : this.resource(found)
  }

  /** The import of a file, always as the same text. */
  to(path: string): string {
    return Imports.specifier(this.file, path)
  }

  statements(more: Import[] = []): Import[] {
    return Imports.sort(Imports.merge([...more, ...this.imports]))
  }

  /** The name of a variable that holds a `name`. */
  static variable(name: string): string {
    return Naming.camel(name)
  }
}
