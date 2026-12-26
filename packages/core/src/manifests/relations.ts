import type { Model } from '../spec/types.ts'
import type { ToMany, ToOne } from './types.ts'

/** The relationships of a model, by what they produce. */
export class Relations {
  /** `belongs_to` and `has` of one model: each adds a `<name>Id` column. */
  static toOne(model: Model): ToOne[] {
    return model.relationships.flatMap((item, index) =>
      Array.isArray(item.model)
        ? []
        : [
            {
              index,
              name: item.name,
              description: item.description,
              model: item.model,
              required: item.required ?? true,
            },
          ],
    )
  }

  /** `has` of a list: a join table, and nothing on the entity. */
  static toMany(model: Model): ToMany[] {
    return model.relationships.flatMap((item, index) =>
      Array.isArray(item.model)
        ? [{ index, name: item.name, model: item.model[0] }]
        : [],
    )
  }
}
