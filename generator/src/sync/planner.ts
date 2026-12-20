import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Kinds } from '../kinds'
import type { ResourceSpec } from '../kinds/types'
import { Graph } from '../manifests/graph'
import { ManifestLoader } from '../manifests/load'
import { MigrationSteps } from '../migrations/steps'
import { Renderer } from '../render'
import { Hash } from '../state/hash'
import { type State, StateStore } from '../state/state'
import { Aliases } from './aliases'
import { Merge } from './merge'
import {
  type FilePlan,
  type Options,
  type Plan,
  type ResourcePlan,
  type ResourceStatus,
  SyncError,
} from './types'

const MARKER = /^<<<<<<< /m

const readOptional = (file: string) =>
  readFile(file, 'utf8').catch(() => undefined)

/** Works out what a sync would do, without writing anything. */
export class Planner {
  private readonly store: StateStore
  private readonly renderer = new Renderer()
  private readonly unmanaged: string[] = []

  constructor(
    private readonly root: string,
    private readonly options: Options,
  ) {
    this.store = new StateStore(root)
  }

  async compute(): Promise<Plan> {
    const graph = new Graph(await ManifestLoader.load(this.root))
    graph.validate()
    const state = await this.store.load()
    await this.assertNoPendingConflicts(state)
    const specs = Kinds.specs(graph)
    const kept = await Promise.all(
      specs.map((spec) => this.resource(spec, state)),
    )

    const removed = await this.removed(specs, state)

    if (this.unmanaged.length > 0 && !this.options.force) {
      throw new SyncError(
        `These files exist but the generator does not manage them:\n  ${this.unmanaged.join('\n  ')}\nMove them, or run with --force to take them over.`,
      )
    }

    const steps = new MigrationSteps(
      graph,
      state,
      !!this.options.allowDestructive,
    )

    const migrations = steps.compute()
    const resources = [...kept, ...removed]
    const aliases = await Aliases.plan(this.root, Aliases.modules(graph))

    return {
      resources,
      aliases,
      migrations,
      next: this.next(state, resources, steps),
      hasChanges:
        migrations.length > 0 ||
        aliases.length > 0 ||
        resources.some((resource) => resource.status !== 'skip'),
    }
  }

  private async assertNoPendingConflicts(state: State) {
    const pending: string[] = []

    for (const file of state.conflicts) {
      const text = await readOptional(path.join(this.root, file))

      if (text !== undefined && MARKER.test(text)) {
        pending.push(file)
      }
    }

    if (pending.length > 0) {
      throw new SyncError(
        `Resolve the conflicts first (look for <<<<<<<):\n  ${pending.join('\n  ')}`,
      )
    }
  }

  private async resource(spec: ResourceSpec, state: State) {
    const rendered = await Promise.all(
      spec.files.map(async (file) => ({
        file,
        text: await this.renderer.render(file),
        template: await this.renderer.source(file.template),
      })),
    )

    const specHash = Hash.of(
      JSON.stringify(
        rendered.map((item) => [
          item.file.path,
          item.template,
          item.file.context,
        ]),
      ),
    )

    const current = await Promise.all(
      rendered.map((item) => this.file(item.file.path, item.text)),
    )

    const files = [...current, ...(await this.dropped(spec, state))]
    const isNew = !state.resources[spec.key]

    return {
      key: spec.key,
      status: Planner.status(files, isNew),
      files,
      specHash,
    }
  }

  private static status(files: FilePlan[], isNew: boolean): ResourceStatus {
    const actions = files.map((file) => file.action)

    if (actions.includes('conflict')) {
      return 'conflict'
    }

    if (actions.includes('merge')) {
      return 'merge'
    }

    if (isNew) {
      return 'create'
    }

    const changed = actions.some((action) =>
      ['create', 'overwrite', 'delete'].includes(action),
    )

    return changed ? 'update' : 'skip'
  }

  /** Files the resource wrote before and no longer does: they go, unless edited. */
  private dropped(spec: ResourceSpec, state: State): Promise<FilePlan[]> {
    const now = new Set(spec.files.map((file) => file.path))
    const before = Object.keys(state.resources[spec.key]?.files ?? {})

    return Promise.all(
      before.filter((file) => !now.has(file)).map((file) => this.gone(file)),
    )
  }

  /** Decides what happens to one generated file. */
  private async file(file: string, generated: string): Promise<FilePlan> {
    const disk = await readOptional(path.join(this.root, file))
    const base = await this.store.readBase(file)
    const plan = (action: FilePlan['action'], text?: string): FilePlan => ({
      path: file,
      action,
      generated,
      text,
    })

    if (disk === undefined) {
      return plan('create', generated)
    }

    if (disk === generated) {
      return plan('unchanged')
    }

    if (base === undefined) {
      this.unmanaged.push(file)

      return plan('overwrite', generated)
    }

    if (disk === base) {
      return plan('overwrite', generated)
    }

    if (generated === base) {
      return plan('unchanged')
    }

    const merged = await Merge.threeWay(disk, base, generated)

    if (merged.conflicts > 0) {
      return plan('conflict', merged.text)
    }

    return merged.text === disk ? plan('unchanged') : plan('merge', merged.text)
  }

  /** Manifests that are gone: their files go too, unless I edited them. */
  private async removed(specs: ResourceSpec[], state: State) {
    const alive = new Set(specs.map((spec) => spec.key))
    const gone = Object.entries(state.resources).filter(
      ([key]) => !alive.has(key),
    )

    return Promise.all(
      gone.map(async ([key, resource]): Promise<ResourcePlan> => {
        const files = await Promise.all(
          Object.keys(resource.files).map((file) => this.gone(file)),
        )

        return { key, status: 'delete', files, specHash: resource.specHash }
      }),
    )
  }

  private async gone(file: string): Promise<FilePlan> {
    const disk = await readOptional(path.join(this.root, file))

    if (disk === undefined) {
      return { path: file, action: 'unchanged' }
    }

    const base = await this.store.readBase(file)
    const edited = base !== undefined && disk !== base
    const keep = edited && !this.options.force

    return { path: file, action: keep ? 'keep-edited' : 'delete' }
  }

  private next(state: State, resources: ResourcePlan[], steps: MigrationSteps) {
    const next: State = {
      ...state,
      resources: {},
      conflicts: [],
      ...steps.snapshots(),
    }

    for (const resource of resources) {
      if (resource.status === 'delete') {
        continue
      }

      next.resources[resource.key] = {
        specHash: resource.specHash,
        files: Object.fromEntries(
          resource.files
            .filter((file) => !['delete', 'keep-edited'].includes(file.action))
            .map((file) => [file.path, Hash.of(file.generated ?? '')]),
        ),
      }

      for (const file of resource.files) {
        if (file.action === 'conflict') {
          next.conflicts.push(file.path)
        }
      }
    }

    return next
  }
}
