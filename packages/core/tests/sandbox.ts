import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Project } from '@yaml-as-code/core'
import { typescript } from '@yaml-as-code/typescript'
import { MANIFESTS } from './manifests.ts'

/** A throw-away project with the sample manifests. */
export class Sandbox {
  private constructor(readonly root: string) {}

  static async create(
    manifests: Record<string, string> = MANIFESTS,
  ): Promise<Sandbox> {
    const sandbox = new Sandbox(await mkdtemp(path.join(tmpdir(), 'yac-')))
    await sandbox.write('yac.yaml', 'spec: v1\nlanguage: typescript\n')
    await mkdir(path.join(sandbox.root, 'manifests'))

    for (const [file, text] of Object.entries(manifests)) {
      await sandbox.write(`manifests/${file}`, text)
    }

    return sandbox
  }

  get project(): Project {
    return new Project(this.root, [typescript])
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
    return this.read(file).then(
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
    return rm(path.join(this.root, file), { recursive: true, force: true })
  }

  remove(): Promise<void> {
    return rm(this.root, { recursive: true, force: true })
  }
}
