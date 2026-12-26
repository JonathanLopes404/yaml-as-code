import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { StateStore } from './state.ts'
import type { FilePlan, Plan } from './types.ts'

/** Carries out a plan: files, base copies and the state file. */
export class Applier {
  private readonly store: StateStore

  constructor(private readonly root: string) {
    this.store = new StateStore(root)
  }

  async apply(plan: Plan): Promise<void> {
    const files = plan.resources.flatMap((resource) => resource.files)

    const migrations: string[] = []

    try {
      // First: if they cannot be written, nothing else should change.
      for (const { file } of plan.database?.migrations ?? []) {
        if (file) {
          const target = path.join(this.root, file.path)
          await mkdir(path.dirname(target), { recursive: true })
          await writeFile(target, file.text, { flag: 'wx' })
          migrations.push(target)
        }
      }

      await this.files(files)
      await this.store.save(plan.next)
    } catch (error) {
      // The state did not change: the next sync writes them again.
      await Promise.all(migrations.map((file) => rm(file, { force: true })))

      throw error
    }
  }

  private async files(files: FilePlan[]): Promise<void> {
    // Every removal first: a moved file may free the place of another.
    for (const file of files) {
      if (file.action === 'delete') {
        await this.remove(file.path)
      }

      if (file.action === 'keep') {
        await this.store.removeBase(file.path)
      }

      if (file.from) {
        await this.remove(file.from)
      }
    }

    for (const file of files) {
      if (file.text !== undefined) {
        const target = path.join(this.root, file.path)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, file.text)
      }

      if (file.generated !== undefined) {
        await this.store.writeBase(file.path, file.generated)
      }
    }
  }

  private async remove(file: string): Promise<void> {
    await rm(path.join(this.root, file), { force: true })
    await this.store.removeBase(file)
  }
}
