import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

/** The manifests the tests run against: their own, not the app's. */
const FIXTURE = path.resolve(import.meta.dirname, 'fixtures/manifests')

/** A throw-away project folder holding a copy of the fixture manifests. */
export class Sandbox {
  private constructor(readonly root: string) {}

  static async create(): Promise<Sandbox> {
    const root = await mkdtemp(path.join(tmpdir(), 'yac-'))
    await cp(FIXTURE, path.join(root, 'manifests'), { recursive: true })

    return new Sandbox(root)
  }

  read(file: string): Promise<string> {
    return readFile(path.join(this.root, file), 'utf8')
  }

  async write(file: string, text: string): Promise<void> {
    const target = path.join(this.root, file)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, text)
  }

  async exists(file: string): Promise<boolean> {
    return readFile(path.join(this.root, file)).then(
      () => true,
      () => false,
    )
  }

  /** Replaces the first occurrence of a text in a file. */
  async replace(file: string, from: string, to: string): Promise<void> {
    const text = await this.read(file)

    if (!text.includes(from)) {
      throw new Error(`"${from}" is not in ${file}`)
    }

    await this.write(file, text.replace(from, to))
  }

  delete(file: string): Promise<void> {
    return rm(path.join(this.root, file), { force: true })
  }

  remove(): Promise<void> {
    return rm(this.root, { recursive: true, force: true })
  }
}
