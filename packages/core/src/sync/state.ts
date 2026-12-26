import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { YAC_FOLDER } from '../consts.ts'
import type { Snapshot } from '../database/types.ts'
import { YacError } from '../errors.ts'
import { SafePath } from '../paths.ts'
import type { State } from './types.ts'

const snapshot = z.looseObject({
  schemas: z.array(z.string()),
  enums: z.array(z.looseObject({ schema: z.string(), name: z.string() })),
  tables: z.record(
    z.string(),
    z.looseObject({ columns: z.array(z.unknown()) }),
  ),
})

const schema = z.strictObject({
  version: z.literal(1),
  resources: z.record(z.string(), z.record(z.string(), z.string())),
  conflicts: z.array(z.string()),
  database: z
    .custom<Snapshot>(
      (value) => snapshot.safeParse(value).success,
      'not a database snapshot',
    )
    .optional(),
  dependencies: z
    .array(z.string().regex(/^(@[\w.-]+\/)?[\w][\w.-]*$/))
    .optional(),
})

/** Reads and writes `.yac/state.json` and the `.yac/base` copies. */
export class StateStore {
  constructor(private readonly root: string) {}

  async load(): Promise<State> {
    let text: string

    try {
      text = await readFile(this.file('state.json'), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }

      return { version: 1, resources: {}, conflicts: [] }
    }

    let state: State

    try {
      state = schema.parse(JSON.parse(text)) as State
    } catch {
      throw new YacError(
        `${YAC_FOLDER}/state.json is damaged: restore it from git`,
      )
    }

    // The paths are deleted and written later: they must stay in the project.
    const files = Object.values(state.resources).flatMap(Object.values)

    for (const file of [...files, ...state.conflicts]) {
      await SafePath.check(this.root, file)
    }

    return state
  }

  async save(state: State): Promise<void> {
    await mkdir(path.join(this.root, YAC_FOLDER), { recursive: true })
    const temporary = this.file('state.json.tmp')
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`)
    await rename(temporary, this.file('state.json'))
  }

  /** The last text generated for a file: the base of the next merge. */
  async readBase(file: string): Promise<string | undefined> {
    return readFile(this.file('base', file), 'utf8').catch(() => undefined)
  }

  async writeBase(file: string, content: string): Promise<void> {
    const target = this.file('base', file)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, content)
  }

  async removeBase(file: string): Promise<void> {
    await rm(this.file('base', file), { force: true })
  }

  private file(...parts: string[]): string {
    return path.join(this.root, YAC_FOLDER, ...parts)
  }
}
