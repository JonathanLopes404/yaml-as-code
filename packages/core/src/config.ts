import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import { z } from 'zod'
import { CONFIG_FILE } from './consts.ts'
import { YacError } from './errors.ts'
import type { Language } from './language.ts'
import { SPEC_VERSION } from './spec/consts.ts'

export interface Settings {
  language: Language
  database?: 'postgres'
}

const schema = z.strictObject({
  spec: z.literal(SPEC_VERSION),
  language: z.string(),
  /** Without it, nothing about the database is generated. */
  database: z.literal('postgres').optional(),
})

export class Config {
  /** The settings of the project, as `yac.yaml` says. */
  static async load(root: string, languages: Language[]): Promise<Settings> {
    const source = await readFile(path.join(root, CONFIG_FILE), 'utf8').catch(
      () => {
        throw new YacError(
          `There is no ${CONFIG_FILE} in ${root}: run yac init`,
        )
      },
    )

    let value: unknown

    try {
      value = parse(source)
    } catch (error) {
      throw new YacError(`${CONFIG_FILE}: ${(error as Error).message}`)
    }

    const parsed = schema.safeParse(value)

    if (!parsed.success) {
      const issues = parsed.error.issues.map(
        (issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`,
      )

      throw new YacError(`${CONFIG_FILE}: ${issues.join('; ')}`)
    }

    const { language, database } = parsed.data

    return {
      language: Config.find(language, languages),
      ...(database && { database }),
    }
  }

  static find(name: string, languages: Language[]): Language {
    const language = languages.find(
      (item) => item.name === name || item.aliases.includes(name),
    )

    if (!language) {
      const names = languages.map((item) => item.name).join(', ')

      throw new YacError(`Unknown language "${name}" (available: ${names})`)
    }

    return language
  }
}
