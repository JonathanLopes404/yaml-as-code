import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Settings } from '../config.ts'
import { Dependencies } from '../dependencies.ts'
import { YacError } from '../errors.ts'
import { Merge } from './merge.ts'
import { MigrationPlanner } from './migration.ts'
import { Outputs } from './render.ts'
import { StateStore } from './state.ts'
import type {
  DatabasePlan,
  FileAction,
  FilePlan,
  Options,
  Output,
  Plan,
  ResourcePlan,
  ResourceStatus,
  State,
} from './types.ts'

const MARKER = /^<<<<<<< /m

/** Works out what a sync would do, without writing anything. */
export class Planner {
  private readonly store: StateStore
  private readonly unmanaged: string[] = []
  /** Paths whose content moves or is deleted: free for another output. */
  private readonly vacated = new Set<string>()

  constructor(
    private readonly root: string,
    private readonly settings: Settings,
    private readonly options: Options = {},
  ) {
    this.store = new StateStore(root)
  }

  async compute(): Promise<Plan> {
    const rendered = await Outputs.render(this.root, this.settings)
    const { outputs, snapshot } = rendered
    const state = await this.store.load()
    await this.assertNoPendingConflicts(state)
    const removed = await this.removed(outputs, state)

    for (const output of outputs) {
      if (await this.carried(output, state)) {
        this.vacated.add(state.resources[output.id]?.[output.template] ?? '')
      }
    }

    const files = new Map<string, FilePlan[]>()

    for (const output of outputs) {
      const plans = files.get(output.id) ?? []
      const left = await this.leftBehind(output, state, outputs)
      files.set(output.id, [...plans, ...left, await this.plan(output, state)])
    }

    for (const [id, plans] of removed) {
      files.set(id, [...(files.get(id) ?? []), ...plans])
    }

    if (this.unmanaged.length > 0 && !this.options.force) {
      throw new YacError(
        `These files exist but yac does not manage them:\n  ${this.unmanaged.join('\n  ')}\nMove them, or run with --force to take them over.`,
      )
    }

    const current = new Set(outputs.map((output) => output.id))
    const resources = [...files]
      .map(([id, plans]): ResourcePlan => {
        const status = !current.has(id)
          ? 'delete'
          : Planner.status(plans, !state.resources[id])

        return { id, status, files: plans }
      })
      .sort((first, second) => first.id.localeCompare(second.id))

    const database = await MigrationPlanner.plan(
      this.root,
      this.settings,
      rendered,
      state,
      this.options,
    )

    // Kept when the database is turned off, so turning it on recreates nothing.
    const shape = snapshot ?? state.database
    const next = {
      ...Planner.next(resources, outputs),
      ...(shape && { database: shape }),
      ...(state.dependencies && { dependencies: state.dependencies }),
    }

    const dependencies = await Dependencies.plan(
      this.root,
      this.settings,
      state.dependencies ?? [],
      Planner.changes(resources, database),
    )

    return {
      resources,
      next,
      dependencies,
      ...(database && { database }),
      hasChanges:
        database !== undefined ||
        resources.some((resource) => resource.status !== 'skip'),
    }
  }

  /** What each file will hold after the sync; `undefined`: it is deleted. */
  private static changes(
    resources: ResourcePlan[],
    database: DatabasePlan | undefined,
  ): Map<string, string | undefined> {
    const changes = new Map<string, string | undefined>()
    const files = resources.flatMap((resource) => resource.files)

    for (const file of files) {
      if (file.action === 'delete') {
        changes.set(file.path, undefined)
      }

      if (file.from) {
        changes.set(file.from, undefined)
      }
    }

    for (const { path: target, text } of files) {
      if (text !== undefined) {
        changes.set(target, text)
      }
    }

    for (const { file } of database?.migrations ?? []) {
      if (file) {
        changes.set(file.path, file.text)
      }
    }

    return changes
  }

  private read(file: string): Promise<string | undefined> {
    return readFile(path.join(this.root, file), 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          return undefined
        }

        throw error
      },
    )
  }

  private async assertNoPendingConflicts(state: State): Promise<void> {
    const pending: string[] = []

    for (const file of state.conflicts) {
      if (MARKER.test((await this.read(file)) ?? '')) {
        pending.push(file)
      }
    }

    if (pending.length > 0) {
      throw new YacError(
        `Resolve the conflicts first (look for <<<<<<<):\n  ${pending.join('\n  ')}`,
      )
    }
  }

  /** Whether the output changed place and takes its old content along. */
  private async carried(output: Output, state: State): Promise<boolean> {
    const before = state.resources[output.id]?.[output.template]

    if (!before || before === output.path) {
      return false
    }

    return (
      (await this.read(before)) !== undefined &&
      (await this.store.readBase(before)) !== undefined
    )
  }

  /**
   * The old place of an output that moved without taking its content: the file
   * stays (there is no base to merge it with) or was already gone.
   */
  private async leftBehind(
    output: Output,
    state: State,
    outputs: Output[],
  ): Promise<FilePlan[]> {
    const before = state.resources[output.id]?.[output.template]

    if (
      !before ||
      before === output.path ||
      outputs.some((item) => item.path === before) ||
      (await this.carried(output, state))
    ) {
      return []
    }

    const gone = (await this.read(before)) === undefined

    return [
      {
        template: output.template,
        path: before,
        action: gone ? 'delete' : 'keep',
      },
    ]
  }

  private async plan(output: Output, state: State): Promise<FilePlan> {
    const before = state.resources[output.id]?.[output.template]
    const file = {
      template: output.template,
      path: output.path,
      generated: output.text,
    }

    const taken = before !== output.path && this.vacated.has(output.path)
    const disk = taken ? undefined : await this.read(output.path)

    if (before && (await this.carried(output, state))) {
      const merged = await Planner.reconcile(
        (await this.read(before)) as string,
        (await this.store.readBase(before)) as string,
        output.text,
      )

      if (disk !== undefined && disk !== merged.text) {
        this.unmanaged.push(output.path)
      }

      const action = merged.conflicts ? 'conflict' : 'move'

      return { ...file, action, from: before, text: merged.text }
    }

    const plan = (action: FileAction, text?: string): FilePlan => ({
      ...file,
      action,
      ...(text !== undefined && { text }),
    })

    if (disk === undefined) {
      return plan('create', output.text)
    }

    if (disk === output.text) {
      return plan('unchanged')
    }

    const base = taken ? undefined : await this.store.readBase(output.path)

    if (base === undefined) {
      this.unmanaged.push(output.path)

      return plan('update', output.text)
    }

    const merged = await Planner.reconcile(disk, base, output.text)

    if (merged.conflicts) {
      return plan('conflict', merged.text)
    }

    if (merged.text === disk) {
      return plan('unchanged')
    }

    return plan(disk === base ? 'update' : 'merge', merged.text)
  }

  private static async reconcile(
    mine: string,
    base: string,
    generated: string,
  ): Promise<{ text: string; conflicts: number }> {
    if (mine === base || mine === generated) {
      return { text: generated, conflicts: 0 }
    }

    if (base === generated) {
      return { text: mine, conflicts: 0 }
    }

    return Merge.threeWay(mine, base, generated)
  }

  /** Outputs that are gone: their files go too, unless they were edited. */
  private async removed(outputs: Output[], state: State) {
    const alive = new Set(outputs.map((item) => `${item.id} ${item.template}`))
    const claimed = new Set(outputs.map((item) => item.path))
    const removed = new Map<string, FilePlan[]>()

    for (const [id, files] of Object.entries(state.resources)) {
      for (const [template, file] of Object.entries(files)) {
        if (alive.has(`${id} ${template}`)) {
          continue
        }

        const action = claimed.has(file) ? 'unchanged' : await this.gone(file)

        if (action === 'delete') {
          this.vacated.add(file)
        }

        const plans = removed.get(id) ?? []
        removed.set(id, [...plans, { template, path: file, action }])
      }
    }

    return removed
  }

  private async gone(file: string): Promise<FileAction> {
    const disk = await this.read(file)

    if (disk === undefined) {
      return 'delete'
    }

    const unchanged = disk === (await this.store.readBase(file))

    return unchanged || this.options.force ? 'delete' : 'keep'
  }

  private static status(files: FilePlan[], isNew: boolean): ResourceStatus {
    const actions = new Set(files.map((file) => file.action))

    for (const status of ['conflict', 'merge', 'move'] as const) {
      if (actions.has(status)) {
        return status
      }
    }

    if (isNew) {
      return 'create'
    }

    return actions.size === 1 && actions.has('unchanged') ? 'skip' : 'update'
  }

  private static next(resources: ResourcePlan[], outputs: Output[]): State {
    const next: State = { version: 1, resources: {}, conflicts: [] }

    for (const output of outputs) {
      next.resources[output.id] ??= {}
      const files = next.resources[output.id] as Record<string, string>
      files[output.template] = output.path
    }

    next.conflicts = resources
      .flatMap((resource) => resource.files)
      .filter((file) => file.action === 'conflict')
      .map((file) => file.path)

    return next
  }
}
