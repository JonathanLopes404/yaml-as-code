import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export interface MergeResult {
  text: string
  conflicts: number
}

/** Three-way merge, the way git does it: `git merge-file`. */
export class Merge {
  /**
   * @param mine what is on disk now (it may have my edits)
   * @param base what the generator wrote last time
   * @param generated what the generator writes now
   */
  static async threeWay(
    mine: string,
    base: string,
    generated: string,
  ): Promise<MergeResult> {
    const dir = await mkdtemp(path.join(tmpdir(), 'merge-'))

    try {
      const files = { mine: 'mine', base: 'base', generated: 'generated' }
      await Promise.all([
        writeFile(path.join(dir, files.mine), mine),
        writeFile(path.join(dir, files.base), base),
        writeFile(path.join(dir, files.generated), generated),
      ])

      const args = ['merge-file', '-p', '-L', 'mine', '-L', 'base']
      args.push('-L', 'generated')
      args.push(...Object.values(files).map((name) => path.join(dir, name)))

      return await Merge.exec(args)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }

  /** `git merge-file` exits with the number of conflicts; 0 is a clean merge. */
  private static async exec(args: string[]): Promise<MergeResult> {
    try {
      const { stdout } = await run('git', args)

      return { text: stdout, conflicts: 0 }
    } catch (error) {
      const failed = error as { code?: number; stdout?: string }
      const conflicts = failed.code ?? -1

      if (conflicts > 0 && conflicts < 127 && failed.stdout !== undefined) {
        return { text: failed.stdout, conflicts }
      }

      throw error
    }
  }
}
