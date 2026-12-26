import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Config, Init, Project, Report, YacError } from '@yaml-as-code/core'
import { Command } from 'commander'
import { LANGUAGES, SKILL_DIRECTORY } from './consts.ts'

export class Cli {
  static async run(argv: string[]): Promise<void> {
    const program = await Cli.program()

    try {
      await program.parseAsync(argv)
    } catch (error) {
      // An expected problem is a message; anything else is a bug, with stack.
      console.error(error instanceof YacError ? error.message : error)
      process.exitCode = 1
    }
  }

  private static async program(): Promise<Command> {
    const manifest = await readFile(
      new URL('../package.json', import.meta.url),
      'utf8',
    )

    const program = new Command()
      .name('yac')
      .description('Generates code from the YAML manifests in ./manifests')
      .version(JSON.parse(manifest).version)
      .option('--root <directory>', 'project folder', process.cwd())

    const root = () => path.resolve(program.opts<{ root: string }>().root)
    const project = () => new Project(root(), LANGUAGES)

    program
      .command('init')
      .description('set up the project; never overwrites a file')
      .option('--language <name>', 'language to generate', 'typescript')
      .option('--templates', 'copy the default templates to customize them')
      .action(async (options: { language: string; templates?: boolean }) => {
        await Init.run(root(), Config.find(options.language, LANGUAGES), {
          ...(options.templates && { templates: true }),
          skill: SKILL_DIRECTORY,
        })

        console.log('Ready. Write your manifests in manifests/, then: yac plan')
      })

    program
      .command('check')
      .description('check the manifests and templates; writes nothing')
      .action(async () => {
        await project().check()
        console.log('No problems found.')
      })

    program
      .command('plan')
      .description('show what sync would apply, without writing anything')
      .option('--check', 'exit with 1 when sync would change something')
      .option('--force', 'plan to take over files yac does not manage')
      .action(async (options: { check?: boolean; force?: boolean }) => {
        const plan = await project().plan(options)
        console.log(Report.render(plan))

        if (options.check && plan.hasChanges) {
          process.exitCode = 1
        }
      })

    program
      .command('sync')
      .description('apply the manifests to the code: only what changed')
      .option('--force', 'take over unmanaged files and delete edited ones')
      .action(async (options: { force?: boolean }) => {
        const plan = await project().sync(options)
        console.log(Report.render(plan))

        if (plan.next.conflicts.length > 0) {
          console.error('Resolve the conflicts marked with <<<<<<<.')
          process.exitCode = 1
        }
      })

    program
      .command('get-references <resource>')
      .description('list what uses <resource> (kind.module.Name)')
      .action(async (resource: string) => {
        for (const user of await project().references(resource)) {
          console.log(user)
        }
      })

    return program
  }
}
