import { Config, type Settings } from './config.ts'
import { YacError } from './errors.ts'
import type { Language } from './language.ts'
import { Graph } from './manifests/graph.ts'
import { Applier } from './sync/applier.ts'
import { Planner } from './sync/planner.ts'
import { Outputs } from './sync/render.ts'
import type { Options, Plan } from './sync/types.ts'

/** The commands that run on a project folder. */
export class Project {
  constructor(
    private readonly root: string,
    private readonly languages: Language[],
  ) {}

  /** Checks the manifests and the templates; writes nothing. */
  async check(): Promise<void> {
    await Outputs.render(this.root, await this.settings())
  }

  /** What `sync` would do. Writes nothing. */
  async plan(options: Options = {}): Promise<Plan> {
    return new Planner(this.root, await this.settings(), options).compute()
  }

  /** Applies the plan: only what changed. */
  async sync(options: Options = {}): Promise<Plan> {
    const plan = await this.plan(options)
    const blocked = plan.database?.blocked ?? []

    if (blocked.length > 0) {
      throw new YacError(`Nothing was written:\n  ${blocked.join('\n  ')}`)
    }

    await new Applier(this.root).apply(plan)

    return plan
  }

  /** The resources that use `target`, written `<kind>.<module>.<Name>`. */
  async references(target: string): Promise<string[]> {
    await this.settings()
    const graph = await Graph.load(this.root)

    if (!graph.get(target)) {
      throw new YacError(
        `\`${target}\` not found: write it as <kind>.<module>.<Name>, such as enum.users.UserRole`,
      )
    }

    return graph.referencesTo(target)
  }

  private settings(): Promise<Settings> {
    return Config.load(this.root, this.languages)
  }
}
