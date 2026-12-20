import type { Field, Graph } from './graph'
import type { ManifestOf } from './types'

type Dto = ManifestOf<'dto'>

/** A DTO that another one extends, with the fields the child drops from it. */
export interface DtoBase {
  dto: Dto
  omit: string[]
}

/** How a DTO builds its fields from the DTOs it `extends` and its own `fields`. */
export class DtoInheritance {
  constructor(private readonly graph: Graph) {}

  /** The DTOs it extends, in order, each with the fields it omits. */
  bases(dto: Dto): DtoBase[] {
    const names = [dto.extends ?? []].flat()
    const found = names.flatMap((name) => {
      const base = this.graph.find('dto', name)

      return base ? [base] : []
    })

    return found.map((base) => ({
      dto: base,
      omit: (dto.omit ?? [])
        .filter((entry) => this.target(entry, found) === base)
        .map((entry) => entry.slice(entry.lastIndexOf('.') + 1)),
    }))
  }

  /** The inherited fields without the omitted ones, then its own, which win. */
  fields(dto: Dto, trail: string[] = []): Field[] {
    if (trail.includes(dto.name)) {
      return []
    }

    const inherited = this.bases(dto).flatMap(({ dto: base, omit }) =>
      this.fields(base, [...trail, dto.name]).filter(
        (field) => !omit.includes(field.name),
      ),
    )

    const own = new Set(dto.fields.map((field) => field.name))

    return [...inherited.filter((field) => !own.has(field.name)), ...dto.fields]
  }

  check(dto: Dto): string[] {
    const names = [dto.extends ?? []].flat()
    const problems = names.flatMap((name) => this.checkBase(dto, name))

    if (problems.length > 0) {
      return problems
    }

    const found = names.map((name) => this.graph.require('dto', name))

    return (dto.omit ?? []).flatMap((entry) =>
      this.checkOmit(dto, entry, found),
    )
  }

  private checkBase(dto: Dto, name: string): string[] {
    if (!this.graph.find('dto', name)) {
      return [`extends ${name} is not a declared dto`]
    }

    return this.reaches(name, dto.name, [])
      ? [`extends ${name} makes an inheritance cycle`]
      : []
  }

  /** Whether `from` extends `target`, directly or through other DTOs. */
  reaches(from: string, target: string, seen: string[] = []): boolean {
    if (from === target) {
      return true
    }

    const dto = this.graph.find('dto', from)

    if (!dto || seen.includes(from)) {
      return false
    }

    return [dto.extends ?? []]
      .flat()
      .some((name) => this.reaches(name, target, [...seen, from]))
  }

  private checkOmit(dto: Dto, entry: string, bases: Dto[]): string[] {
    const name = entry.slice(entry.lastIndexOf('.') + 1)

    if (!entry.includes('.') && bases.length > 1) {
      return [
        `omit ${entry} must be written <DTO>.${name}, extends has several`,
      ]
    }

    const base = this.target(entry, bases)

    if (!base) {
      return [`omit ${entry}: ${entry.split('.')[0]} is not in extends`]
    }

    if (!this.fields(base).some((field) => field.name === name)) {
      return [`omit ${entry}: ${name} is not a field of ${base.name}`]
    }

    if (dto.fields.some((field) => field.name === name)) {
      return [`omit ${entry}: ${name} is also declared in fields`]
    }

    return []
  }

  /** The base an `omit` entry points at: the only one, or the one it names. */
  private target(entry: string, bases: Dto[]): Dto | undefined {
    const dot = entry.lastIndexOf('.')

    if (dot === -1) {
      return bases.length === 1 ? bases[0] : undefined
    }

    return bases.find((base) => base.name === entry.slice(0, dot))
  }
}
