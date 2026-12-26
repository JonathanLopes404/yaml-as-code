import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import Handlebars from 'handlebars'
import { parse } from 'yaml'
import { z } from 'zod'
import { TEMPLATES_FOLDER } from '../consts.ts'
import { YacError } from '../errors.ts'
import type { Language } from '../language.ts'
import type { Resource } from '../manifests/types.ts'
import { Naming } from '../naming.ts'
import type { Template, TemplateParts } from './types.ts'

const frontMatter = z.strictObject({ path: z.string().min(1).optional() })

/**
 * The templates of a project: the defaults of the language, each replaced by
 * the file of the same name in `.yac/templates`, if there is one.
 */
export class TemplateSet {
  private constructor(private readonly templates: Map<string, Template>) {}

  static async load(root: string, language: Language): Promise<TemplateSet> {
    const custom = path.join(root, TEMPLATES_FOLDER)
    await TemplateSet.assertKnown(custom, language)

    const handlebars = Handlebars.create()
    handlebars.registerHelper({
      kebab: (value: string) => Naming.kebab(value),
      snake: (value: string) => Naming.snake(value),
      camel: (value: string) => Naming.camel(value),
      pascal: (value: string) => Naming.pascal(value),
      // `CreateUserDTO` without `DTO`, for the name of a file.
      trim: (value: string, suffix: string) =>
        value.endsWith(suffix) && value !== suffix
          ? value.slice(0, -suffix.length)
          : value,
      ...language.helpers,
    })

    const templates = new Map<string, Template>()

    for (const id of language.templates) {
      const fallback = path.join(language.templatesDirectory, `${id}.hbs`)
      const original = TemplateSet.split(await readFile(fallback, 'utf8'), id)
      const file = `${TEMPLATES_FOLDER}/${id}.hbs`
      const source = await readFile(path.join(root, file), 'utf8').catch(
        () => undefined,
      )

      const own =
        source === undefined ? undefined : TemplateSet.split(source, file)

      // A template with only front-matter moves the file and keeps the body.
      const body = own?.body.trim() ? own.body : undefined
      const location = own?.path ?? original.path

      if (!location) {
        throw new YacError(`${fallback}: the front-matter needs a path`)
      }

      templates.set(id, {
        id,
        file: body ? file : `${id}.hbs`,
        path: handlebars.compile(location, { noEscape: true, strict: true }),
        body: handlebars.compile(body ?? original.body, {
          noEscape: true,
        }),
      })
    }

    return new TemplateSet(templates)
  }

  /** The path a template writes for a resource, relative to the project. */
  path(id: string, resource: Resource): string {
    return this.pathWith(id, {
      kind: resource.kind,
      name: resource.name,
      ...TemplateSet.moduleVariables(resource.module),
    })
  }

  /** The path of a template that does not belong to one resource. */
  pathWith(id: string, variables: Record<string, string>): string {
    const template = this.get(id)

    return this.run(template, () => template.path(variables)).trim()
  }

  static moduleVariables(module: string) {
    return { module, modulePath: module.replaceAll('.', '/') }
  }

  render(id: string, context: Record<string, unknown>): string {
    const template = this.get(id)

    return this.run(template, () => template.body(context))
  }

  private get(id: string): Template {
    const template = this.templates.get(id)

    if (!template) {
      throw new Error(`No template ${id}`)
    }

    return template
  }

  private run(template: Template, action: () => string): string {
    try {
      return action()
    } catch (error) {
      throw new YacError(`${template.file}: ${(error as Error).message}`)
    }
  }

  private static split(source: string, file: string): TemplateParts {
    const match = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(
      source,
    )

    if (!match) {
      return { body: source }
    }

    let value: unknown

    try {
      value = parse(match[1] ?? '') ?? {}
    } catch (error) {
      throw new YacError(`${file}: ${(error as Error).message}`)
    }

    const parsed = frontMatter.safeParse(value)

    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => issue.message)

      throw new YacError(`${file}: front-matter: ${issues.join('; ')}`)
    }

    return {
      ...(parsed.data.path && { path: parsed.data.path }),
      body: source.slice(match[0].length),
    }
  }

  /** A misspelled file in `.yac/templates` would be silently ignored. */
  private static async assertKnown(directory: string, language: Language) {
    const entries = await readdir(directory, { recursive: true }).catch(
      () => [],
    )

    const unknown = entries
      .map((entry) => entry.split(path.sep).join('/'))
      .filter((entry) => entry.endsWith('.hbs'))
      .filter((entry) => !language.templates.includes(entry.slice(0, -4)))

    if (unknown.length > 0) {
      const names = language.templates.map((id) => `${id}.hbs`).join(', ')

      throw new YacError(
        `Unknown template in ${TEMPLATES_FOLDER}: ${unknown.join(', ')} (there are ${names})`,
      )
    }
  }
}
