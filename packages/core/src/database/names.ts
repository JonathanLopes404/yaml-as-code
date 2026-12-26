import { Naming } from '../naming.ts'
import type { Model } from '../spec/types.ts'

/** How manifests are called in the database. */
export class DatabaseNames {
  /** One schema per module; a submodule joins with `_`. */
  static schema(module: string): string {
    return module.replaceAll('.', '_')
  }

  static table(model: Model): string {
    return model.table ?? Naming.plural(Naming.snake(model.name))
  }

  /** `Order` has `[Tag]` as `tags`: `order_tags`. */
  static joinTable(model: Model, relationship: string): string {
    return `${Naming.snake(model.name)}_${Naming.snake(relationship)}`
  }

  static enum(name: string): string {
    return Naming.snake(name)
  }

  static column(name: string): string {
    return Naming.snake(name)
  }
}
