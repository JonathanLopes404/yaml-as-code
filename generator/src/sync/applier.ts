import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { MigrationWriter } from '../migrations/writer'
import { StateStore } from '../state/state'
import type { FilePlan, Options, Plan } from './types'

/** Carries out a plan: files, base copies, migrations and the state file. */
export class Applier {
  private readonly store: StateStore

  constructor(
    private readonly root: string,
    private readonly options: Options,
  ) {
    this.store = new StateStore(root)
  }

  async apply(plan: Plan): Promise<void> {
    const files = plan.resources.flatMap((resource) => resource.files)
    await Promise.all(files.map((file) => this.file(file)))
    const names = MigrationWriter.names(
      plan.migrations,
      (this.options.now ?? (() => new Date()))(),
    )

    await Promise.all(
      plan.migrations.map((step, index) =>
        MigrationWriter.write(this.root, names[index] ?? '', step),
      ),
    )

    await Promise.all(
      plan.aliases.map((edit) =>
        writeFile(path.join(this.root, edit.path), edit.content),
      ),
    )

    await this.store.save({
      ...plan.next,
      migrations: [...plan.next.migrations, ...names],
    })
  }

  private async file(file: FilePlan): Promise<void> {
    const target = path.join(this.root, file.path)

    if (file.action === 'delete') {
      await rm(target, { force: true })
      await this.store.removeBase(file.path)

      return
    }

    if (file.action === 'keep-edited') {
      await this.store.removeBase(file.path)

      return
    }

    if (file.text !== undefined && file.action !== 'unchanged') {
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, file.text)
    }

    if (file.generated !== undefined) {
      await this.store.writeBase(file.path, file.generated)
    }
  }
}
