import {
  appendFile,
  cp,
  mkdir,
  readFile,
  realpath,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { CONFIG_FILE, TEMPLATES_FOLDER } from './consts.ts'
import type { Language } from './language.ts'
import { SPEC_VERSION } from './spec/consts.ts'

export class Init {
  /**
   * Sets a project up. It never overwrites, so it is safe to run again: what a
   * project already has in `AGENTS.md` and `CLAUDE.md` is only added to.
   */
  static async run(
    root: string,
    language: Language,
    options: {
      /** The default is `postgres`. */
      database?: 'postgres' | 'none'
      templates?: boolean
      skill?: string
      agents?: string
    } = {},
  ): Promise<void> {
    const database = options.database === 'none' ? '' : 'database: postgres\n'

    await mkdir(path.join(root, 'manifests'), { recursive: true })
    await writeFile(
      path.join(root, CONFIG_FILE),
      `spec: ${SPEC_VERSION}\nlanguage: ${language.name}\n${database}`,
      { flag: 'wx' },
    ).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') {
        throw error
      }
    })

    const keep = { recursive: true, force: false }

    if (options.templates) {
      const target = path.join(root, TEMPLATES_FOLDER)
      await cp(language.templatesDirectory, target, keep)
    }

    if (options.skill) {
      await cp(options.skill, path.join(root, '.claude/skills/yac'), keep)
    }

    if (options.agents) {
      await Init.agents(root, options.agents)
    }
  }

  /** What makes AI agents change the manifests instead of the code. */
  private static async agents(root: string, source: string): Promise<void> {
    await cp(path.join(source, 'rules'), path.join(root, '.claude/rules'), {
      recursive: true,
      force: false,
    })

    const agents = path.join(root, 'AGENTS.md')
    const claude = path.join(root, 'CLAUDE.md')
    const section = await readFile(path.join(source, 'section.md'), 'utf8')
    await Init.add(agents, section, '## YAML as Code', '# Agent instructions')

    // A `CLAUDE.md` that is a link to `AGENTS.md` would import itself.
    const linked =
      (await realpath(claude).catch(() => claude)) === (await realpath(agents))

    if (!linked) {
      await Init.add(claude, '@AGENTS.md\n', '@AGENTS.md')
    }
  }

  /** Appends a text to a file, unless the file already has its marker. */
  private static async add(
    file: string,
    text: string,
    marker: string,
    title?: string,
  ): Promise<void> {
    const current = await readFile(file, 'utf8').catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
          throw error
        }

        return ''
      },
    )

    if (current.includes(marker)) {
      return
    }

    const before = current ? '\n' : title ? `${title}\n\n` : ''

    await appendFile(file, `${before}${text}`)
  }
}
