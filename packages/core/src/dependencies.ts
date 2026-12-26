import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { Settings } from './config.ts'
import { YacError } from './errors.ts'
import type { DependencyPlan } from './sync/types.ts'

const run = promisify(execFile)

/** The packages of a project that yac takes care of. */
export class Dependencies {
  /**
   * What is missing is installed. Only what yac itself installed (`added`) is
   * removed, and only once nothing imports it.
   */
  static async plan(
    root: string,
    { language, database }: Settings,
    added: string[],
    changes = new Map<string, string | undefined>(),
  ): Promise<DependencyPlan> {
    const wanted = language.packages.wanted({ ...(database && { database }) })
    const installed = new Set(await language.packages.installed(root))
    const plan: DependencyPlan = {
      install: wanted.filter((item) => !installed.has(item.name)),
      remove: [],
      keep: [],
    }

    const names = new Set(wanted.map((item) => item.name))

    for (const name of added) {
      if (names.has(name) || !installed.has(name)) {
        continue
      }

      const files = await language.packages.importers(root, name, changes)

      if (files.length > 0) {
        plan.keep.push({ name, files })
      } else {
        plan.remove.push(name)
      }
    }

    return plan
  }

  /** The commands of a plan, as a person would type them. */
  static async commands(
    root: string,
    { language }: Settings,
    { install, remove }: DependencyPlan,
  ): Promise<string[][]> {
    return install.length + remove.length > 0
      ? language.packages.commands(root, install, remove)
      : []
  }

  static async run(root: string, commands: string[][]): Promise<void> {
    const shell = process.platform === 'win32'

    for (const [program = '', ...args] of commands) {
      // On Windows the package managers are scripts, which need a shell.
      const escaped = shell ? args.map((item) => `"${item}"`) : args

      await run(program, escaped, { cwd: root, shell }).catch(
        (error: Error & { stdout?: string; stderr?: string }) => {
          const output = `${error.stderr ?? ''}${error.stdout ?? ''}`.trim()

          throw new YacError(
            `\`${[program, ...args].join(' ')}\` failed:\n${output || error.message}`,
          )
        },
      )
    }
  }

  /** What yac has installed once a plan is carried out. */
  static added(
    before: string[],
    { install, remove }: DependencyPlan,
  ): string[] {
    const names = new Set([...before, ...install.map((item) => item.name)])

    for (const name of remove) {
      names.delete(name)
    }

    return [...names].sort()
  }
}
