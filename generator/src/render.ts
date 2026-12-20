import { readFile } from 'node:fs/promises'
import path from 'node:path'
import Handlebars from 'handlebars'
import type { FileSpec } from './kinds/types'

const TEMPLATES = path.resolve(import.meta.dirname, '../templates')

/** Fills a template with the data of a file spec. */
export class Renderer {
  private readonly compiled = new Map<string, HandlebarsTemplateDelegate>()
  private readonly sources = new Map<string, string>()

  /** The text of a template; part of what a resource's hash covers. */
  async source(template: string): Promise<string> {
    const cached = this.sources.get(template)

    if (cached !== undefined) {
      return cached
    }

    const text = await readFile(path.join(TEMPLATES, template), 'utf8')
    this.sources.set(template, text)

    return text
  }

  async render(spec: FileSpec): Promise<string> {
    let compiled = this.compiled.get(spec.template)

    if (!compiled) {
      // `noEscape`: this is source code, not HTML.
      compiled = Handlebars.compile(await this.source(spec.template), {
        noEscape: true,
      })

      this.compiled.set(spec.template, compiled)
    }

    return compiled(spec.context)
  }
}
