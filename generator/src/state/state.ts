import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

export interface ColumnSnapshot {
  /** `varchar(255)`, `integer`, or the name of an enum type. */
  sql: string
  nullable: boolean
  /** `users.users.id`: the column this column has a foreign key to. */
  references?: string
}

export interface ModelSnapshot {
  /** The Postgres schema: one per module. */
  schema: string
  table: string
  /** `false`: a join table, with no `id` and no timestamps. */
  base?: false
  /** The columns that are unique together. */
  unique?: string[]
  columns: Record<string, ColumnSnapshot>
}

export interface ResourceState {
  /** Hash of what the resource asks for: data and templates. */
  specHash: string
  /** Hash of the text generated for each file. */
  files: Record<string, string>
}

export interface State {
  version: 1
  resources: Record<string, ResourceState>
  /** Schemas the migrations have created. */
  schemas: string[]
  models: Record<string, ModelSnapshot>
  enums: Record<string, string[]>
  migrations: string[]
  /** Files that still hold conflict markers. */
  conflicts: string[]
}

const DIR = '.generator'

/** Reads and writes `.generator/state.json` and the `.generator/base` copies. */
export class StateStore {
  constructor(private readonly root: string) {}

  static empty(): State {
    return {
      version: 1,
      resources: {},
      schemas: [],
      models: {},
      enums: {},
      migrations: [],
      conflicts: [],
    }
  }

  async load(): Promise<State> {
    try {
      const text = await readFile(this.file('state.json'), 'utf8')

      return { ...StateStore.empty(), ...JSON.parse(text) }
    } catch {
      return StateStore.empty()
    }
  }

  async save(state: State): Promise<void> {
    await mkdir(path.join(this.root, DIR), { recursive: true })
    await writeFile(
      this.file('state.json'),
      `${JSON.stringify(state, null, 2)}\n`,
    )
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
    return path.join(this.root, DIR, ...parts)
  }
}
