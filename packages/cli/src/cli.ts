import { readFile } from 'node:fs/promises'
import path from 'node:path'
import {
  Config,
  Init,
  type Options,
  Project,
  Report,
  YacError,
} from '@yaml-as-code/core'
import { Command, Option } from 'commander'
import { AGENTS_DIRECTORY, LANGUAGES, SKILL_DIRECTORY } from './consts.ts'

type PlanOptions = Options & { check?: boolean }

interface InitOptions {
  language: string
  database: 'postgres' | 'none'
  templates?: boolean
  install: boolean
}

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

  private static pending(commands: string[][]): void {
    if (commands.length > 0) {
      const lines = commands.map((command) => `  ${command.join(' ')}`)
      console.log(`Not installed. To do it:\n${lines.join('\n')}`)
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
      .option('--language <name>', 'typescript (or ts)', 'typescript')
      .addOption(
        new Option('--database <name>', 'database of the project')
          .choices(['postgres', 'none'])
          .default('postgres'),
      )
      .option('--templates', 'copy the default templates to customize them')
      .option('--no-install', 'do not run the package manager')
      .action(async (options: InitOptions) => {
        await Init.run(root(), Config.find(options.language, LANGUAGES), {
          database: options.database,
          ...(options.templates && { templates: true }),
          skill: SKILL_DIRECTORY,
          agents: AGENTS_DIRECTORY,
        })

        if (options.install) {
          await project().install()
        } else {
          Cli.pending((await project().dependencies()).commands)
        }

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
      .option('--allow-destructive', 'plan migrations that drop data')
      .action(async (options: PlanOptions) => {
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
      .option('--allow-destructive', 'write migrations that drop data')
      .option('--no-migration', 'record the database change, write no file')
      .option('--no-install', 'do not run the package manager')
      .action(async (options: Options & { install: boolean }) => {
        const plan = await project().sync(options)
        console.log(Report.render(plan))

        if (options.install) {
          await project().install()
        } else {
          Cli.pending((await project().dependencies()).commands)
        }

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
