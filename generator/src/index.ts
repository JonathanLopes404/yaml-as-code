import { Graph } from './manifests/graph'
import { ManifestLoader } from './manifests/load'
import { References } from './manifests/references'
import { Report } from './report'
import { Applier } from './sync/applier'
import { Planner } from './sync/planner'
import type { Options, Plan } from './sync/types'

export { ManifestError } from './manifests/load'
export { MigrationError } from './migrations/steps'
export { Report } from './report'
export type { Options, Plan } from './sync/types'
export { SyncError } from './sync/types'

/** The commands: `validate`, `plan`, `sync` and `get-references`. */
export class Generator {
  /** Reads the manifests and checks them; writes nothing. */
  static async validate(root: string): Promise<void> {
    await new Planner(root, {}).compute()
  }

  /** What `sync` would do. Writes nothing. */
  static plan(root: string, options: Options = {}): Promise<Plan> {
    return new Planner(root, options).compute()
  }

  /** Applies the plan: only what changed. */
  static async sync(root: string, options: Options = {}): Promise<Plan> {
    const plan = await new Planner(root, options).compute()
    await new Applier(root, options).apply(plan)

    return plan
  }

  /** The resources that use `target`, written `<kind>.<module>.<Name>`. */
  static async references(root: string, target: string): Promise<string[]> {
    const graph = new Graph(await ManifestLoader.load(root))

    return new References(graph).to(target)
  }

  static report(plan: Plan): string {
    return Report.render(plan)
  }
}
