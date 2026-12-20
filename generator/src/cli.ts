import path from 'node:path'
import { Command } from 'commander'
import { Generator, ManifestError, MigrationError, SyncError } from './index'

const program = new Command()
  .name('yaml-as-code')
  .description('Generates code from the YAML manifests in ./manifests')
  .option('--root <dir>', 'project folder', process.cwd())

const root = () => path.resolve(program.opts<{ root: string }>().root)

async function run(action: () => Promise<number>): Promise<void> {
  try {
    process.exitCode = await action()
  } catch (error) {
    const known =
      error instanceof ManifestError ||
      error instanceof MigrationError ||
      error instanceof SyncError

    console.error(known ? (error as Error).message : error)
    process.exitCode = 1
  }
}

program
  .command('validate')
  .description('check the manifests and the references between them')
  .action(() =>
    run(async () => {
      await Generator.validate(root())
      console.log('The manifests are valid.')

      return 0
    }),
  )

program
  .command('plan')
  .description('show what sync would apply, without writing anything')
  .option('--check', 'exit with 1 when sync would change something')
  .option('--force', 'plan to take over files the generator does not manage')
  .action((options: { check?: boolean; force?: boolean }) =>
    run(async () => {
      const plan = await Generator.plan(root(), { force: options.force })
      console.log(Generator.report(plan))

      return options.check && plan.hasChanges ? 1 : 0
    }),
  )

program
  .command('sync')
  .description('apply the manifests to the code: only what changed')
  .option('--force', 'take over unmanaged files and delete edited ones')
  .option('--allow-destructive', 'allow migrations that drop columns or tables')
  .action((options: { force?: boolean; allowDestructive?: boolean }) =>
    run(async () => {
      const plan = await Generator.sync(root(), options)
      console.log(Generator.report(plan))
      const conflict = plan.resources.some((item) => item.status === 'conflict')

      if (conflict) {
        console.error('\nConflicts: fix the markers, then run sync again.')
      }

      return conflict ? 1 : 0
    }),
  )

program
  .command('get-references <resource>')
  .description('list the resources that use <resource> (kind.module.Name)')
  .action((resource: string) =>
    run(async () => {
      for (const user of await Generator.references(root(), resource)) {
        console.log(user)
      }

      return 0
    }),
  )

await program.parseAsync()
