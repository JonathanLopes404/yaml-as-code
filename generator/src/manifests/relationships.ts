import { Naming } from '../naming'
import type { ManifestOf, Resource } from './types'

type Model = ManifestOf<'model'>
type Relationship = Model['relationships'][number]

/** A link to one record: a foreign key column on the model. */
export type ToOne = Relationship & { model: string }

/** A link to many records, on both sides: a join table. */
export type ToMany = Relationship & { model: [string] }

/** Reads the relationships of a model, and writes the join tables they imply. */
export class Relationships {
  static toOne(model: Model): ToOne[] {
    return model.relationships.filter(
      (item): item is ToOne => !Array.isArray(item.model),
    )
  }

  static toMany(model: Model): ToMany[] {
    return model.relationships.filter((item): item is ToMany =>
      Array.isArray(item.model),
    )
  }

  /** `Order has [Tag] as tags` is `OrderTag`, unless `through` names it. */
  static joinName(owner: Model, item: ToMany): string {
    return (
      item.through ??
      `${owner.name}${Naming.pascal(Naming.singular(item.name))}`
    )
  }

  /** The resources plus a join model for each list relationship. */
  static expand(resources: Resource[]): Resource[] {
    const joins = resources.flatMap((resource) => {
      const { manifest } = resource

      if (manifest.kind !== 'model') {
        return []
      }

      return Relationships.toMany(manifest).map((item) =>
        Relationships.join(resource, manifest, item),
      )
    })

    return [...resources, ...joins]
  }

  private static join(
    resource: Resource,
    owner: Model,
    item: ToMany,
  ): Resource {
    const name = Relationships.joinName(owner, item)
    const [target] = item.model

    const manifest: Model = {
      kind: 'model',
      name,
      module: owner.module,
      description: `Join table of ${owner.name}.${item.name}: links each ${owner.name} to its ${target} records.`,
      base: false,
      fields: [],
      relationships: [
        {
          name: Naming.camel(owner.name),
          type: 'belongs_to',
          model: owner.name,
          strict: true,
        },
        {
          name: Naming.camel(target),
          type: 'belongs_to',
          model: target,
          strict: item.strict,
        },
      ],
    }

    return {
      key: `model/${owner.module}/${name}`,
      file: resource.file,
      manifest,
      source: resource.source,
    }
  }
}
