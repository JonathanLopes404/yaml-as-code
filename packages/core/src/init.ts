import { cp, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { CONFIG_FILE, TEMPLATES_FOLDER } from './consts.ts'
import type { Language } from './language.ts'
import { SPEC_VERSION } from './spec/consts.ts'

export class Init {
  /** Sets a project up. It never overwrites, so it is safe to run again. */
  static async run(
    root: string,
    language: Language,
    options: { templates?: boolean; skill?: string } = {},
  ): Promise<void> {
    await mkdir(path.join(root, 'manifests'), { recursive: true })
    await writeFile(
      path.join(root, CONFIG_FILE),
      `spec: ${SPEC_VERSION}\nlanguage: ${language.name}\n`,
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
  }
}
