import type { Settings } from '../config.ts'
import { DatabaseNames } from '../database/names.ts'
import { SnapshotBuilder } from '../database/snapshot.ts'
import type { Snapshot } from '../database/types.ts'
import { CheckError } from '../errors.ts'
import { Graph } from '../manifests/graph.ts'
import type { Resource } from '../manifests/types.ts'
import { SafePath } from '../paths.ts'
import { TemplateSet } from '../templates/set.ts'
import type { Output, Rendered } from './types.ts'

export class Outputs {
  private readonly outputs: Output[] = []
  private readonly owners = new Map<string, string>()

  private constructor(
    private readonly root: string,
    private readonly settings: Settings,
    private readonly graph: Graph,
    private readonly templates: TemplateSet,
  ) {}

  /** Every file the manifests ask for, rendered in memory. */
  static async render(root: string, settings: Settings): Promise<Rendered> {
    const graph = await Graph.load(root)
    const templates = await TemplateSet.load(root, settings.language)
    const renderer = new Outputs(root, settings, graph, templates)
    const snapshot = settings.database
      ? SnapshotBuilder.build(graph)
      : undefined

    await renderer.resources(snapshot)
    await renderer.shared()

    if (snapshot) {
      await renderer.database(snapshot)
    }

    return {
      outputs: renderer.outputs,
      graph,
      templates,
      ...(snapshot && { snapshot }),
    }
  }

  private get scope() {
    return { graph: this.graph, database: this.settings.database !== undefined }
  }

  private async shared(): Promise<void> {
    for (const template of this.settings.language.shared(this.scope)) {
      await this.add(
        'shared',
        template,
        this.templates.pathWith(template, {}),
        {},
      )
    }
  }

  private async resources(snapshot: Snapshot | undefined): Promise<void> {
    const { language } = this.settings

    for (const resource of this.graph.resources) {
      for (const template of language.templatesFor(resource, this.scope)) {
        await this.add(
          resource.id,
          template,
          this.templates.path(template, resource),
          language.context({
            template,
            resource,
            graph: this.graph,
            pathOf: (id, target) => this.templates.path(id, target),
            pathOfShared: (id) => this.templates.pathWith(id, {}),
            ...(snapshot && { snapshot }),
          }),
        )
      }
    }
  }

  private async database(snapshot: Snapshot): Promise<void> {
    const { database } = this.settings.language
    const tables = Object.values(snapshot.tables)

    if (tables.length === 0) {
      return
    }

    const schemas = new Set(tables.map((table) => table.schema))
    const modules = [
      ...new Set(
        this.graph.resources
          .filter((resource) => resource.kind === 'model')
          .map((resource) => resource.module),
      ),
    ]
      .filter((module) => schemas.has(DatabaseNames.schema(module)))
      .sort()

    const pathOfModule = (module: string) =>
      this.templates.pathWith(database.module, {
        name: module,
        ...TemplateSet.moduleVariables(module),
      })

    const input = {
      graph: this.graph,
      snapshot,
      pathOf: (id: string, target: Resource) => this.templates.path(id, target),
      pathOfModule,
      pathOfIndex: this.templates.pathWith(database.index, {}),
    }

    for (const module of modules) {
      await this.add(
        `database.${module}`,
        database.module,
        pathOfModule(module),
        database.context({ ...input, template: database.module, module }),
      )
    }

    await this.add(
      'database',
      database.index,
      input.pathOfIndex,
      database.context({ ...input, template: database.index }),
    )
  }

  private async add(
    id: string,
    template: string,
    target: string,
    context: Record<string, unknown>,
  ): Promise<void> {
    const file = await SafePath.check(this.root, target)
    const owner = `${id} (${template})`
    const other = this.owners.get(file.toLowerCase())

    if (other) {
      throw new CheckError([
        { file, message: `written by both ${other} and ${owner}` },
      ])
    }

    this.owners.set(file.toLowerCase(), owner)
    this.outputs.push({
      id,
      template,
      path: file,
      text: this.templates.render(template, context),
    })
  }
}
