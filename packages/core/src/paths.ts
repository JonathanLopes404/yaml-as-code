import { lstat, realpath } from 'node:fs/promises'
import path from 'node:path'
import { PROTECTED_FOLDERS } from './consts.ts'
import { YacError } from './errors.ts'

export class SafePath {
  /**
   * A generated file must stay inside the project: rejects absolute paths,
   * `..`, links that leave the folder and the folders of git and yac.
   */
  static async check(root: string, file: string): Promise<string> {
    const parts = file.split('/')
    const invalid =
      path.isAbsolute(file) ||
      file.includes('\\') ||
      parts.some((part) => ['', '.', '..'].includes(part)) ||
      PROTECTED_FOLDERS.includes((parts[0] ?? '').toLowerCase())

    if (invalid) {
      throw new YacError(`"${file}" is not a valid path inside the project`)
    }

    const base = await realpath(root)
    let current = base

    for (const part of parts) {
      current = path.join(current, part)
      const found = await lstat(current).catch(() => undefined)

      if (!found) {
        break
      }

      if (found.isSymbolicLink()) {
        const target = await realpath(current).catch(() => undefined)

        if (!target?.startsWith(`${base}${path.sep}`)) {
          throw new YacError(`"${file}" goes through a link out of the project`)
        }
      }
    }

    return file
  }
}
