import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Dependency, PackageTool } from '@yaml-as-code/core'
import {
  DATABASE_DEPENDENCIES,
  DEPENDENCIES,
  LOCKFILES,
  PACKAGE_COMMANDS,
  SKIPPED_FOLDERS,
  SOURCE_FILE,
} from './consts.ts'
import type { PackageJson, PackageManager } from './types.ts'

export class Packages {
  static readonly tool: PackageTool = {
    wanted: ({ database }) => [
      ...DEPENDENCIES,
      ...(database ? DATABASE_DEPENDENCIES : []),
    ],
    installed: (root) => Packages.installed(root),
    importers: (root, name, changes) => Packages.importers(root, name, changes),
    commands: (root, install, remove) =>
      Packages.commands(root, install, remove),
  }

  private static async installed(root: string): Promise<string[]> {
    const manifest = await Packages.manifest(root)

    return Object.keys({
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.optionalDependencies,
    })
  }

  private static async manifest(folder: string): Promise<PackageJson> {
    const text = await readFile(
      path.join(folder, 'package.json'),
      'utf8',
    ).catch(() => '{}')

    return JSON.parse(text) as PackageJson
  }

  private static async importers(
    root: string,
    name: string,
    changes: Map<string, string | undefined>,
  ): Promise<string[]> {
    // Types are used by whoever imports the package they describe.
    const imported = name.replace(/^@types\//, '')
    const escaped = imported.replaceAll('.', '\\.')
    const statement = new RegExp(
      `(?:from|import|require\\()\\s*\\(?\\s*['"]${escaped}(?:/[^'"]*)?['"]`,
    )

    const files = new Set(await Packages.sources(root, ''))

    for (const file of changes.keys()) {
      if (SOURCE_FILE.test(file)) {
        files.add(file)
      }
    }

    const found: string[] = []

    for (const file of [...files].sort()) {
      const text = changes.has(file)
        ? changes.get(file)
        : await readFile(path.join(root, file), 'utf8')

      if (text !== undefined && statement.test(text)) {
        found.push(file)
      }
    }

    return found
  }

  private static async sources(
    root: string,
    folder: string,
  ): Promise<string[]> {
    const entries = await readdir(path.join(root, folder), {
      withFileTypes: true,
    })

    const files: string[] = []

    for (const entry of entries) {
      const file = folder ? `${folder}/${entry.name}` : entry.name

      if (entry.isDirectory()) {
        const skipped =
          entry.name.startsWith('.') || SKIPPED_FOLDERS.includes(entry.name)

        if (!skipped) {
          files.push(...(await Packages.sources(root, file)))
        }
      } else if (entry.isFile() && SOURCE_FILE.test(entry.name)) {
        files.push(file)
      }
    }

    return files
  }

  private static async commands(
    root: string,
    install: Dependency[],
    remove: string[],
  ): Promise<string[][]> {
    const manager = await Packages.manager(root)
    const { add, development, remove: uninstall } = PACKAGE_COMMANDS[manager]
    const commands: string[][] = []

    // A workspace root only takes a dependency when told it is meant.
    const workspace = await readFile(
      path.join(root, 'pnpm-workspace.yaml'),
      'utf8',
    ).catch(() => '')

    const flags =
      manager === 'pnpm' && /^packages:/m.test(workspace) ? ['-w'] : []

    if (remove.length > 0) {
      commands.push([manager, uninstall, ...flags, ...remove])
    }

    for (const isDevelopment of [false, true]) {
      const items = install
        .filter((item) => item.development === isDevelopment)
        .map((item) => `${item.name}@${item.range}`)

      if (items.length > 0) {
        const saved = isDevelopment ? [development] : []
        commands.push([manager, ...add, ...flags, ...saved, ...items])
      }
    }

    return commands
  }

  /** `packageManager` or the lockfile, here or in a folder above; else npm. */
  private static async manager(root: string): Promise<PackageManager> {
    let folder = path.resolve(root)

    while (true) {
      const { packageManager } = await Packages.manifest(folder)
      const declared = packageManager?.split('@')[0]

      if (declared && declared in PACKAGE_COMMANDS) {
        return declared as PackageManager
      }

      const entries = await readdir(folder)
      const lockfile = LOCKFILES.find(([file]) => entries.includes(file))

      if (lockfile) {
        return lockfile[1]
      }

      const parent = path.dirname(folder)

      if (parent === folder) {
        return 'npm'
      }

      folder = parent
    }
  }
}
