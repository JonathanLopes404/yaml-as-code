import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { type Document, isNode, LineCounter, parseDocument } from 'yaml'
import { YacError } from '../errors.ts'
import { KINDS } from '../spec/consts.ts'
import { manifestSchema } from '../spec/schema.ts'
import type { Diagnostic } from '../types.ts'
import type { Loaded, Resource } from './types.ts'

export class ManifestLoader {
  /** Reads every manifest under `<root>/manifests`, collecting all errors. */
  static async load(root: string): Promise<Loaded> {
    const directory = path.join(root, 'manifests')
    const found = await stat(directory).catch(() => undefined)

    if (!found?.isDirectory()) {
      throw new YacError(`There is no manifests/ folder in ${root}`)
    }

    const entries = await readdir(directory, { recursive: true })
    const files = entries.filter((entry) => /\.ya?ml$/.test(entry)).sort()
    const loaded: Loaded = {
      resources: [],
      broken: new Set(),
      diagnostics: [],
    }

    for (const file of files) {
      const source = await readFile(path.join(directory, file), 'utf8')
      const label = `manifests/${file.split(path.sep).join('/')}`
      ManifestLoader.read(label, source, loaded)
    }

    return loaded
  }

  private static read(file: string, source: string, loaded: Loaded): void {
    const lineCounter = new LineCounter()
    const document = parseDocument(source, { lineCounter, prettyErrors: false })
    const lineAt = (offset: number) => lineCounter.linePos(offset).line

    if (document.errors.length > 0) {
      for (const error of document.errors) {
        const message =
          error.code === 'MULTIPLE_DOCS'
            ? 'write one manifest per file'
            : error.message

        loaded.diagnostics.push({ file, line: lineAt(error.pos[0]), message })
      }

      return
    }

    const lineOf = (property: PropertyKey[]) =>
      ManifestLoader.line(document, property, lineAt)

    let value: unknown

    try {
      value = document.toJS()
    } catch (error) {
      loaded.diagnostics.push({ file, message: (error as Error).message })

      return
    }

    const parsed = manifestSchema.safeParse(value)

    if (!parsed.success) {
      loaded.diagnostics.push(
        ...parsed.error.issues.map((issue): Diagnostic => {
          const at = issue.path.join('.')
          const message =
            at === 'kind'
              ? `kind must be one of ${KINDS.join(', ')}`
              : issue.message

          return {
            file,
            line: lineOf(issue.path),
            message: at && at !== 'kind' ? `${at}: ${message}` : message,
          }
        }),
      )

      const { kind, module, name, parent } = (value ?? {}) as Record<
        string,
        unknown
      >

      loaded.broken.add(
        kind === 'module'
          ? `module.${parent ? `${parent}.` : ''}${name}`
          : `${kind}.${module}.${name}`,
      )

      return
    }

    const manifest = parsed.data

    // A module is its own path: `fiscal.nfe` is `nfe` with `parent: fiscal`.
    const module =
      manifest.kind === 'module'
        ? [manifest.parent, manifest.name].filter(Boolean).join('.')
        : manifest.module

    loaded.resources.push({
      id:
        manifest.kind === 'module'
          ? `module.${module}`
          : `${manifest.kind}.${module}.${manifest.name}`,
      kind: manifest.kind,
      module,
      name: manifest.name,
      manifest,
      file,
      lineOf,
    } satisfies Resource)
  }

  /** The line of a property, or of its closest parent that exists. */
  private static line(
    document: Document,
    property: PropertyKey[],
    lineAt: (offset: number) => number,
  ): number | undefined {
    for (let length = property.length; length >= 0; length--) {
      const node =
        length === 0
          ? document.contents
          : document.getIn(property.slice(0, length), true)

      if (isNode(node) && node.range) {
        return lineAt(node.range[0])
      }
    }

    return undefined
  }
}
