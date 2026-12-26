import { NATIVE_TYPES } from '../spec/consts.ts'
import type { Dto, DtoField, NativeType } from '../spec/types.ts'
import type { Graph } from './graph.ts'
import { Rules } from './rules.ts'
import type { Resource } from './types.ts'
import { DefaultValue } from './values.ts'

const isNative = (type: string): type is NativeType =>
  (NATIVE_TYPES as readonly string[]).includes(type)

export class DtoChecks {
  /** What a DTO declares itself. */
  static check(graph: Graph, resource: Resource, dto: Dto): void {
    graph.unique(
      resource,
      dto.fields.map((field, index) => [field.name, ['fields', index, 'name']]),
      'field',
    )

    if (dto.omit && !dto.extends) {
      graph.report(resource, ['omit'], '`omit` needs `extends`')
    }

    dto.fields.forEach((field, index) => {
      if (field.type === 'array' || field.type === 'set') {
        DtoChecks.collection(graph, resource, field, index)

        return
      }

      DtoChecks.single(graph, resource, field, index)
    })
  }

  /** The fields of the base that are kept, then its own. */
  static merge(
    graph: Graph,
    resource: Resource,
    own: Dto,
    base: Resource,
  ): Resource {
    const parent = base.manifest as Dto
    const full = (text: string) =>
      graph.lookup(base, text, ['custom_field_type', 'enum', 'dto'])?.id ?? text

    const omitted = new Set(own.omit ?? [])

    for (const name of omitted) {
      if (!parent.fields.some((field) => field.name === name)) {
        graph.report(
          resource,
          ['omit'],
          `omit: \`${name}\` is not a field of ${base.name}`,
        )
      }
    }

    // References are written in full: they were meant from the base.
    const inherited = parent.fields
      .filter((field) => !omitted.has(field.name))
      .map((field) => ({
        ...field,
        type: DtoChecks.isBuiltin(field.type) ? field.type : full(field.type),
        ...(field.items && {
          items: {
            ...field.items,
            type: isNative(field.items.type)
              ? field.items.type
              : full(field.items.type),
          },
        }),
      }))

    const taken = new Set(inherited.map((field) => field.name))

    return {
      ...resource,
      base: base.id,
      manifest: {
        ...own,
        fields: [
          ...inherited,
          ...own.fields.filter((field, index) => {
            if (taken.has(field.name)) {
              graph.report(
                resource,
                ['fields', index, 'name'],
                `\`${field.name}\` is already in ${base.name}`,
              )
            }

            return !taken.has(field.name)
          }),
        ],
      },
    }
  }

  /** What only the DTO with what it inherits can tell. */
  static whole(graph: Graph, resource: Resource, dto: Dto): void {
    if (dto.fields.length === 0) {
      graph.report(resource, ['fields'], 'a dto needs at least one field')
    }

    if (DtoChecks.reaches(graph, resource, resource.id, new Set())) {
      graph.report(resource, ['fields'], '`items` makes a cycle of DTOs')
    }
  }

  private static reaches(
    graph: Graph,
    from: Resource,
    target: string,
    seen: Set<string>,
  ): boolean {
    const dto = from.manifest as Dto

    return dto.fields.some((field) => {
      const next = field.items && graph.lookup(from, field.items.type, ['dto'])

      if (!next || seen.has(next.id)) {
        return false
      }

      seen.add(next.id)

      return next.id === target || DtoChecks.reaches(graph, next, target, seen)
    })
  }

  private static isBuiltin(type: string): boolean {
    return type === 'array' || type === 'set' || isNative(type)
  }

  private static single(
    graph: Graph,
    resource: Resource,
    field: DtoField,
    index: number,
  ): void {
    const path = ['fields', index]
    const label = `field ${field.name}`

    const collection = field.items ?? field.min_items ?? field.max_items

    if (collection !== undefined) {
      graph.report(
        resource,
        path,
        `${label}: items, min_items and max_items are for array and set`,
      )
    }

    const checked = graph.checkType(resource, field, index)

    if (!checked || field.default === undefined) {
      return
    }

    for (const problem of DtoChecks.default(graph, resource, field)) {
      graph.report(resource, [...path, 'default'], `${label}: ${problem}`)
    }
  }

  private static default(
    graph: Graph,
    resource: Resource,
    field: DtoField,
  ): string[] {
    const value = field.default as NonNullable<DtoField['default']>
    const type = graph.fieldType(resource, field.type)

    if (type.form === 'enum') {
      const manifest = type.resource.manifest
      const values = manifest.kind === 'enum' ? manifest.values : []

      return values.some((item) => item.name === value)
        ? []
        : [`the default must be the name of a value of ${type.resource.name}`]
    }

    const custom =
      type.form === 'custom' &&
      type.resource.manifest.kind === 'custom_field_type'
        ? [type.resource.manifest]
        : []

    return DefaultValue.check(type.type, value, [...custom, field])
  }

  private static collection(
    graph: Graph,
    resource: Resource,
    field: DtoField,
    index: number,
  ): void {
    const path = ['fields', index]
    const report = (message: string) => {
      graph.report(resource, path, `field ${field.name}: ${message}`)
    }

    if (field.default !== undefined) {
      report('array and set take no default')
    }

    for (const problem of Rules.check(undefined, field)) {
      report(`${problem}: write it in items`)
    }

    const { min_items, max_items } = field

    if (
      min_items !== undefined &&
      max_items !== undefined &&
      min_items > max_items
    ) {
      report('min_items is above max_items')
    }

    const { items } = field

    if (!items) {
      report(`${field.type} needs items`)

      return
    }

    const set = field.type === 'set'

    // Two equal dates or objects are two items of a `Set`.
    if (set && (items.type === 'date' || items.type === 'datetime')) {
      report('set items must be simple values')
    }

    if (isNative(items.type)) {
      for (const problem of Rules.check(items.type, items)) {
        report(`items: ${problem}`)
      }

      return
    }

    const found = graph.resolve(
      resource,
      [...path, 'items', 'type'],
      items.type,
      set
        ? ['custom_field_type', 'enum']
        : ['custom_field_type', 'enum', 'dto'],
    )

    if (!found) {
      return
    }

    const type =
      found.manifest.kind === 'custom_field_type'
        ? found.manifest.type
        : undefined

    for (const problem of Rules.check(type, items)) {
      report(`items: ${problem}`)
    }
  }
}
