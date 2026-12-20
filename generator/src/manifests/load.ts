import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'yaml'
import { Relationships } from './relationships'
import { manifestSchema } from './schema'
import type { Resource } from './types'

export class ManifestError extends Error {}

export class ManifestLoader {
  /** Reads every `*.yaml` under `<root>/manifests`, sorted by path. */
  static async load(root: string): Promise<Resource[]> {
    const dir = path.join(root, 'manifests')
    const entries = await readdir(dir, { recursive: true })
    const files = entries.filter((entry) => entry.endsWith('.yaml')).sort()
    const resources = Relationships.expand(
      await Promise.all(files.map((file) => ManifestLoader.read(dir, file))),
    )

    const keys = new Set<string>()

    for (const resource of resources) {
      if (keys.has(resource.key)) {
        throw new ManifestError(
          `${resource.file}: ${resource.key} is declared twice`,
        )
      }

      keys.add(resource.key)
    }

    return resources
  }

  private static async read(dir: string, file: string): Promise<Resource> {
    const source = await readFile(path.join(dir, file), 'utf8')
    const label = `manifests/${file}`
    const parsed = await manifestSchema.safeParseAsync(parse(source))

    if (!parsed.success) {
      const issues = parsed.error.issues
        .map(
          (issue) => `  ${issue.path.join('.') || '(root)'}: ${issue.message}`,
        )
        .join('\n')

      throw new ManifestError(`${label}\n${issues}`)
    }

    const manifest = parsed.data

    return {
      key: `${manifest.kind}/${manifest.module}/${manifest.name}`,
      file: label,
      manifest,
      source,
    }
  }
}
