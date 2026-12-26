import {
  type ContextInput,
  type Dto,
  type DtoField,
  Naming,
  type NativeType,
  type Resource,
} from '@yaml-as-code/core'
import { LINE_WIDTH } from './consts.ts'
import { Contexts } from './contexts.ts'
import { Imports } from './imports.ts'
import { Literals } from './literals.ts'
import { TypeNames } from './type-names.ts'
import type { Rules } from './types.ts'

/** What a value of each native type is validated with. */
const SCHEMAS: Record<NativeType, string[]> = {
  string: ['.string()'],
  integer: ['.int()'],
  boolean: ['.boolean()'],
  uuid: ['.uuid()'],
  // A `Date`, or its ISO text: coercion alone would read `0` as a date.
  date: ['.union([z.date(), z.iso.date()])', '.pipe(z.coerce.date())'],
  datetime: [
    '.union([z.date(), z.iso.datetime({ offset: true })])',
    '.pipe(z.coerce.date())',
  ],
}

export class DtoContexts {
  private static schemaName(name: string): string {
    const bare = name.endsWith('DTO') && name !== 'DTO' ? name.slice(0, -3) : ''

    return `${Naming.camel(bare || name)}Schema`
  }

  /** The type of a DTO is what its schema gives back. */
  static type({ resource, pathOf }: ContextInput) {
    const from = Imports.specifier(
      pathOf('dto/dto', resource),
      pathOf('dto/schema', resource),
    )

    const schema = DtoContexts.schemaName(resource.name)

    return {
      schema,
      imports: Imports.sort([
        Imports.statement('zod', ['z'], true),
        Imports.statement(from, [schema], true),
      ]),
    }
  }

  static schema(input: ContextInput) {
    const { resource, pathOf } = input
    const schema = DtoContexts.schemaName(resource.name)
    const names = new TypeNames(input, pathOf('dto/schema', resource), [
      'z',
      schema,
    ])

    const fields = (resource.manifest as Dto).fields.map((field) => {
      const chain = DtoContexts.field(input, names, field)
      const single = `  ${field.name}: z${chain.join('')},`

      return {
        name: field.name,
        description: Contexts.comment(field.description),
        expression:
          single.length <= LINE_WIDTH
            ? `z${chain.join('')}`
            : `z\n    ${chain.join('\n    ')}`,
      }
    })

    return {
      schema,
      fields,
      imports: names.statements([Imports.statement('zod', ['z'], false)]),
    }
  }

  /** The calls after `z` that validate a field. */
  private static field(
    input: ContextInput,
    names: TypeNames,
    field: DtoField,
  ): string[] {
    const chain =
      field.type === 'array' || field.type === 'set'
        ? DtoContexts.collection(input, names, field)
        : DtoContexts.value(input, names, field.type, field)

    if (!field.required) {
      chain.push('.nullable()')
    }

    if (field.default !== undefined) {
      chain.push(`.default(${DtoContexts.default(input, names, field)})`)
    } else if (!field.required) {
      chain.push('.default(null)')
    }

    return [...chain, `.describe(${Literals.of(field.description.trim())})`]
  }

  private static collection(
    input: ContextInput,
    names: TypeNames,
    field: DtoField,
  ): string[] {
    const items = field.items as NonNullable<DtoField['items']>
    const nested = input.graph.lookup(input.resource, items.type, ['dto'])
    // There are no cycles: the other schema already exists.
    const item = nested
      ? DtoContexts.reference(input, names, nested)
      : `z${DtoContexts.value(input, names, items.type, items).join('')}`

    const { min_items, max_items } = field
    const chain = [`.array(${item})`]

    if (field.type === 'array') {
      if (min_items !== undefined) {
        chain.push(`.min(${min_items})`)
      }

      if (max_items !== undefined) {
        chain.push(`.max(${max_items})`)
      }

      return chain
    }

    chain.push('.transform((items) => new Set(items))')

    // Counted after the repeated items are gone.
    if (min_items !== undefined) {
      chain.push(
        `.refine((items) => items.size >= ${min_items}, 'minimum size is ${min_items}')`,
      )
    }

    if (max_items !== undefined) {
      chain.push(
        `.refine((items) => items.size <= ${max_items}, 'maximum size is ${max_items}')`,
      )
    }

    return chain
  }

  private static value(
    input: ContextInput,
    names: TypeNames,
    type: string,
    rules: Rules,
  ): string[] {
    const found = input.graph.lookup(input.resource, type, [
      'custom_field_type',
      'enum',
    ])

    if (found?.manifest.kind === 'enum') {
      return [`.enum(${names.resource(found, false)})`]
    }

    const custom =
      found?.manifest.kind === 'custom_field_type' ? found.manifest : undefined

    const native = (custom?.type ?? type) as NativeType
    const all = { ...custom, ...rules }

    return [
      ...SCHEMAS[native],
      ...(all.length === undefined ? [] : [`.length(${all.length})`]),
      ...(all.min_length === undefined ? [] : [`.min(${all.min_length})`]),
      ...(all.max_length === undefined ? [] : [`.max(${all.max_length})`]),
      ...(all.regex === undefined
        ? []
        : [`.regex(/${new RegExp(all.regex).source}/)`]),
      ...(all.min === undefined ? [] : [`.min(${all.min})`]),
      ...(all.max === undefined ? [] : [`.max(${all.max})`]),
    ]
  }

  /** The schema of another DTO, imported. */
  private static reference(
    input: ContextInput,
    names: TypeNames,
    target: Resource,
  ): string {
    return names.from(
      names.to(input.pathOf('dto/schema', target)),
      DtoContexts.schemaName(target.name),
      false,
      target.module,
    )
  }

  private static default(
    input: ContextInput,
    names: TypeNames,
    field: DtoField,
  ): string {
    const type = input.graph.fieldType(input.resource, field.type)

    if (type.form === 'enum') {
      return `${names.resource(type.resource, false)}.${field.default}`
    }

    return type.type === 'date' || type.type === 'datetime'
      ? '() => new Date()'
      : Literals.of(field.default)
  }
}
