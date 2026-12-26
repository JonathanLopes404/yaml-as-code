import { type ContextInput, Naming, type Resource } from '@yaml-as-code/core'
import { Imports } from './imports.ts'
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
      default:
        throw new Error(`No data for the template ${template}`)
    }
  }

  private static comment(text: string): string {
    return text.trim().replaceAll('*/', '*\\/')
  }

  private static literal(text: string): string {
    const escaped = JSON.stringify(text).slice(1, -1)

    return `'${escaped.replaceAll('\\"', '"').replaceAll("'", "\\'")}'`
  }

  private static values(resource: Resource) {
    const manifest = resource.manifest

    if (manifest.kind !== 'enum') {
      return []
    }

    return manifest.values.map((item) => ({
      name: item.name,
      value: item.value,
      literal: Contexts.literal(item.value),
      description: item.description && Contexts.comment(item.description),
    }))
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
  ) {
    const used = new Set(taken)
    const locals = new Map<string, string>()
    const imports: Import[] = []

    const properties = Properties.of(resource, graph).map(
      (property): Property => {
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
          imports.push(Imports.statement(from, [name], typeOnly))
        }

        return {
          ...property,
          type: local,
          sample: property.sample.replace(target.name, local),
        }
      },
    )

    return { properties, imports }
  }

  private static freeName(target: Resource, used: Set<string>): string {
    const prefixed = `${Naming.pascal(target.module)}${target.name}`
    let name = used.has(target.name) ? prefixed : target.name

    for (let number = 2; used.has(name); number++) {
      name = `${prefixed}${number}`
    }

    return name
  }

  private static ownNames({ resource }: ContextInput): string[] {
    const { name } = resource

    return [name, `${name}Props`, `New${name}Props`]
  }

  private static key(properties: Property[]) {
    return properties.find((property) => property.primaryKey)
  }

  private static entity(input: ContextInput) {
    const { resource, pathOf } = input
    const file = pathOf('model/entity', resource)
    const typesFrom = Imports.specifier(file, pathOf('model/types', resource))
    const names = [`New${resource.name}Props`, `${resource.name}Props`]
    const { properties, imports } = Contexts.properties(
      input,
      file,
      Contexts.ownNames(input),
      true,
    )

    return {
      imports: Imports.sort([
        ...imports,
        Imports.statement(typesFrom, names, true),
      ]),
      typesFrom,
      key: Contexts.key(properties),
      fields: Contexts.commented(properties),
    }
  }

  private static types(input: ContextInput) {
    const file = input.pathOf('model/types', input.resource)
    const { properties, imports } = Contexts.properties(
      input,
      file,
      Contexts.ownNames(input),
      true,
    )

    return {
      imports: Imports.sort(imports),
      key: Contexts.key(properties),
      fields: Contexts.commented(properties),
    }
  }

  private static test(input: ContextInput) {
    const { resource, pathOf } = input
    const file = pathOf('model/test', resource)
    const entity = Imports.specifier(file, pathOf('model/entity', resource))
    const { properties, imports } = Contexts.properties(
      input,
      file,
      [...Contexts.ownNames(input), 'describe', 'expect', 'it'],
      false,
    )

    return {
      imports: Imports.sort([
        Imports.statement('vitest', ['describe', 'expect', 'it'], false),
        Imports.statement(entity, [resource.name], false),
        ...imports,
      ]),
      key: Contexts.key(properties),
      // The test creates the entity without its key.
      fields: properties
        .filter((property) => !property.primaryKey)
        .map((property) => ({
          ...property,
          sample: property.nullable ? 'null' : property.sample,
        })),
    }
  }

  private static commented(properties: Property[]) {
    return properties.map(({ enumResource, ...property }) => ({
      ...property,
      description: Contexts.comment(property.description),
    }))
  }
}
