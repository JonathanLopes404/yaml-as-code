import {
  type Field,
  type Graph,
  type Model,
  type NativeType,
  Relations,
  type Resource,
} from '@yaml-as-code/core'
import { TYPES } from './consts.ts'
import { Literals } from './literals.ts'
import type { Default, Property } from './types.ts'

export class Properties {
  /** The fields of a model, then the foreign keys of its relationships. */
  static of(resource: Resource, graph: Graph): Property[] {
    const model = resource.manifest as Model
    const own = model.fields.map((field) =>
      Properties.field(field, resource, graph),
    )

    const keys = Relations.toOne(model).map((item): Property => {
      const target = graph.model(resource, item.model)

      return {
        name: `${item.name}Id`,
        description: item.description,
        ...TYPES[graph.primaryKey(target).type],
        nullable: !item.required,
        primaryKey: false,
      }
    })

    return [...own, ...keys]
  }

  private static field(
    field: Field,
    resource: Resource,
    graph: Graph,
  ): Property {
    const base = {
      name: field.name,
      description: field.description,
      nullable: !field.required,
      primaryKey: field.primary_key,
    }

    const type = graph.fieldType(resource, field.type)

    if (type.form !== 'enum') {
      const value = field.default

      return {
        ...base,
        ...TYPES[type.type],
        ...(value !== undefined && {
          default: Properties.default(value, type),
        }),
      }
    }

    const manifest = type.resource.manifest
    const member =
      manifest.kind === 'enum' ? (manifest.values[0]?.name ?? '') : ''

    return {
      ...base,
      type: manifest.name,
      sample: `${manifest.name}.${member}`,
      enumResource: type.resource,
      ...(field.default !== undefined && {
        default: {
          expression: `${manifest.name}.${field.default}`,
          assertion: `toEqual(${manifest.name}.${field.default})`,
        },
      }),
    }
  }

  private static default(
    value: string | number | boolean,
    type: { type: NativeType },
  ): Default {
    if (type.type === 'date' || type.type === 'datetime') {
      return { expression: 'new Date()', assertion: 'toBeInstanceOf(Date)' }
    }

    const expression = Literals.of(value)

    return { expression, assertion: `toEqual(${expression})` }
  }
}
