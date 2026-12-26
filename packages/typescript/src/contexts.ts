import { type ContextInput, Naming, type Resource } from '@yaml-as-code/core'
import { LINE_WIDTH } from './consts.ts'
import { DtoContexts } from './dto.ts'
import { Imports } from './imports.ts'
import { Literals } from './literals.ts'
import { OperationContexts } from './operations.ts'
import { Properties } from './properties.ts'
import type { Import, Property } from './types.ts'

/** The data of each template. Changing it breaks custom templates. */
export class Contexts {
  static build(input: ContextInput): Record<string, unknown> {
    const { template, resource } = input

    const base = {
      name: resource.name,
      module: resource.module,
      modulePath: resource.module.replaceAll('.', '/'),
      description: Contexts.comment(resource.manifest.description),
    }

    switch (template) {
      case 'enum/enum':
        return { ...base, values: Contexts.values(resource) }

      case 'model/entity':
        return { ...base, ...Contexts.entity(input) }

      case 'model/types':
        return { ...base, ...Contexts.types(input) }

      case 'model/test':
        return { ...base, ...Contexts.test(input) }

      case 'error/error':
        return { ...base, ...Contexts.error(input) }

      case 'error/test':
        return { ...base, ...Contexts.errorTest(input) }

      case 'dto/dto':
        return { ...base, ...DtoContexts.type(input) }

      case 'dto/schema':
        return { ...base, ...DtoContexts.schema(input) }

      case 'repository/port':
        return { ...base, ...OperationContexts.port(input) }

      case 'repository/implementation':
        return { ...base, ...OperationContexts.implementation(input) }

      case 'repository/mapper':
        return { ...base, ...OperationContexts.mapper(input) }

      case 'query/port':
        return { ...base, ...OperationContexts.query(input) }

      case 'query/implementation':
        return { ...base, ...OperationContexts.queryImplementation(input) }

      default:
        throw new Error(`No data for the template ${template}`)
    }
  }

  static comment(text: string): string {
    return text.trim().replaceAll('*/', '*\\/')
  }

  private static values(resource: Resource) {
    const manifest = resource.manifest

    if (manifest.kind !== 'enum') {
      return []
    }

    return manifest.values.map((item) => ({
      name: item.name,
      value: item.value,
      literal: Literals.of(item.value),
      description: item.description && Contexts.comment(item.description),
    }))
  }

  /**
   * The model it extends, under a name that is free in the file, and whether
   * another one extends it. A child declares only its `own` members.
   */
  private static inheritance({ resource, graph }: ContextInput) {
    const models = graph.resources.filter(
      (item) => item.manifest.kind === 'model',
    )

    const parent = models.find((model) => model.id === resource.base)
    const inherited = new Set(
      parent ? Properties.of(parent, graph).map((item) => item.name) : [],
    )

    return {
      parent,
      local:
        parent &&
        Contexts.freeName(parent, new Set(Contexts.ownNames(resource))),
      extended: models.some((model) => model.base === resource.id),
      own: (property: Property) => !inherited.has(property.name),
    }
  }

  /**
   * The properties with the enum types imported into `file`. Two names that
   * clash, with each other or with `taken`, get the module in front.
   */
  private static properties(
    { resource, graph, pathOf }: ContextInput,
    file: string,
    taken: string[],
    typeOnly: boolean,
    {
      /** A default names an enum member: the file needs more than its type. */
      usesDefaults = false,
      /** The properties whose types the file writes down. */
      declares = (_property: Property): boolean => true,
    } = {},
  ) {
    const used = new Set(taken)
    const locals = new Map<string, string>()
    const imports: Import[] = []

    const all = Properties.of(resource, graph)
    const values = new Set(
      all.flatMap((item) =>
        usesDefaults && item.default && item.enumResource
          ? [item.enumResource.id]
          : [],
      ),
    )

    const properties = all.map((property): Property => {
      const target = property.enumResource

      if (!target) {
        return property
      }

      let local = locals.get(target.id)

      if (!local) {
        local = Contexts.freeName(target, used)
        used.add(local)
        locals.set(target.id, local)

        const name =
          local === target.name ? local : `${target.name} as ${local}`

        const from = Imports.specifier(file, pathOf('enum/enum', target))
        const onlyType = typeOnly && !values.has(target.id)
        const needed =
          values.has(target.id) ||
          all.some(
            (item) => item.enumResource?.id === target.id && declares(item),
          )

        if (needed) {
          imports.push(Imports.statement(from, [name], onlyType))
        }
      }

      const rename = (text: string) => text.replace(target.name, local)

      return {
        ...property,
        type: local,
        sample: rename(property.sample),
        ...(property.default && {
          default: {
            expression: rename(property.default.expression),
            assertion: rename(property.default.assertion),
          },
        }),
      }
    })

    return { properties, imports }
  }

  static freeName(
    target: Pick<Resource, 'name' | 'module'>,
    used: Set<string>,
  ): string {
    const prefixed = `${Naming.pascal(target.module)}${target.name}`
    let name = used.has(target.name) ? prefixed : target.name

    for (let number = 2; used.has(name); number++) {
      name = `${prefixed}${number}`
    }

    return name
  }

  private static ownNames({ name }: Resource): string[] {
    return [name, `${name}Props`, `New${name}Props`, `${name}State`]
  }

  private static key(properties: Property[]) {
    return properties.find((property) => property.primaryKey)
  }

  /** What `create` does not ask for: the key and what has a default. */
  private static creation(name: string, properties: Property[]) {
    const defaults = properties.filter((property) => property.default)
    const key = Contexts.key(properties)
    const omitted = [...(key ? [key] : []), ...defaults]

    return {
      key,
      defaults: Contexts.commented(defaults),
      /** The names, as a union of literals. */
      omitted: omitted.map((item) => `'${item.name}'`).join(' | '),
      /** What the entity holds: only its key may be missing. */
      stateType: defaults.length > 0 ? `${name}State` : `New${name}Props`,
    }
  }

  private static entity(input: ContextInput) {
    const { resource, pathOf } = input
    const file = pathOf('model/entity', resource)
    const typesFrom = Imports.specifier(file, pathOf('model/types', resource))
    const { parent, local, extended, own } = Contexts.inheritance(input)
    const { properties, imports } = Contexts.properties(
      input,
      file,
      [...Contexts.ownNames(resource), ...(local ? [local] : [])],
      true,
      { usesDefaults: true, declares: own },
    )

    const creation = Contexts.creation(resource.name, properties)
    const names = [
      ...new Set([
        `New${resource.name}Props`,
        `${resource.name}Props`,
        creation.stateType,
      ]),
    ]

    if (parent && local) {
      const from = Imports.specifier(file, pathOf('model/entity', parent))
      const name = local === parent.name ? local : `${parent.name} as ${local}`
      imports.push(Imports.statement(from, [name], false))
    }

    return {
      imports: Imports.sort([
        ...imports,
        Imports.statement(typesFrom, names, true),
      ]),
      typesFrom,
      base: local && { name: local },
      extended,
      ...creation,
      fields: Contexts.commented(properties),
      ownFields: Contexts.commented(properties.filter(own)),
    }
  }

  private static types(input: ContextInput) {
    const file = input.pathOf('model/types', input.resource)
    const { parent, local, own } = Contexts.inheritance(input)
    const { properties, imports } = Contexts.properties(
      input,
      file,
      [
        ...Contexts.ownNames(input.resource),
        ...(local ? [`${local}Props`] : []),
      ],
      true,
      { declares: own },
    )

    if (parent && local) {
      const from = Imports.specifier(file, input.pathOf('model/types', parent))
      const name =
        local === parent.name
          ? `${local}Props`
          : `${parent.name}Props as ${local}Props`

      imports.push(Imports.statement(from, [name], true))
    }

    return {
      imports: Imports.sort(imports),
      base: local && { name: local, props: `${local}Props` },
      ...Contexts.creation(input.resource.name, properties),
      fields: Contexts.commented(properties),
      ownFields: Contexts.commented(properties.filter(own)),
    }
  }

  private static test(input: ContextInput) {
    const { resource, pathOf } = input
    const file = pathOf('model/test', resource)
    const entity = Imports.specifier(file, pathOf('model/entity', resource))
    const { parent, local } = Contexts.inheritance(input)
    const { properties, imports } = Contexts.properties(
      input,
      file,
      [
        ...Contexts.ownNames(resource),
        ...(local ? [local] : []),
        'describe',
        'expect',
        'it',
      ],
      false,
    )

    if (parent && local) {
      const from = Imports.specifier(file, pathOf('model/entity', parent))
      const name = local === parent.name ? local : `${parent.name} as ${local}`
      imports.push(Imports.statement(from, [name], false))
    }

    return {
      base: local && { name: local },
      imports: Imports.sort([
        Imports.statement('vitest', ['describe', 'expect', 'it'], false),
        Imports.statement(entity, [resource.name], false),
        ...imports,
      ]),
      ...Contexts.creation(resource.name, properties),
      // `create` takes neither the key nor what has a default.
      fields: properties
        .filter((property) => !property.primaryKey && !property.default)
        .map((property) => ({
          ...property,
          sample: property.nullable ? 'null' : property.sample,
        })),
    }
  }

  /** Fixed, for logs: what varies goes in the fields, never in the text. */
  private static message(name: string): string {
    const text = Naming.snake(name.replace(/(?<=.)Error$/, ''))

    return text.charAt(0).toUpperCase() + text.slice(1).replaceAll('_', ' ')
  }

  private static error(input: ContextInput) {
    const { resource, pathOf } = input
    const file = pathOf('error/error', resource)
    const { properties, imports } = Contexts.properties(
      input,
      file,
      [resource.name],
      true,
    )

    const message = Contexts.message(resource.name)

    return {
      imports: Imports.sort(imports),
      message,
      /** Whether `super('…')` does not fit in one line. */
      wraps: `    super('${message}')`.length > LINE_WIDTH,
      fields: Contexts.commented(properties),
    }
  }

  private static errorTest(input: ContextInput) {
    const { resource, pathOf } = input
    const file = pathOf('error/test', resource)
    const from = Imports.specifier(file, pathOf('error/error', resource))
    const { properties, imports } = Contexts.properties(
      input,
      file,
      [resource.name, 'describe', 'expect', 'it'],
      false,
    )

    const fields = properties.map((property) => ({
      ...property,
      sample: property.nullable ? 'null' : property.sample,
    }))

    return {
      imports: Imports.sort([
        Imports.statement('vitest', ['describe', 'expect', 'it'], false),
        Imports.statement(from, [resource.name], false),
        // A field that may be null needs no value of its enum.
        ...imports.filter((statement) =>
          fields.some((field) =>
            statement.names.some((name) =>
              field.sample.startsWith(`${name.split(' as ').at(-1)}.`),
            ),
          ),
        ),
      ]),
      message: Contexts.message(resource.name),
      fields,
    }
  }

  private static commented(properties: Property[]) {
    return properties.map(({ enumResource, ...property }) => ({
      ...property,
      description: Contexts.comment(property.description),
    }))
  }
}
