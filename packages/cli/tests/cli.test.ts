import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const run = promisify(execFile)
/** The built command: run `pnpm build` first. */
const BIN = path.resolve(import.meta.dirname, '../dist/bin.js')

describe('yac', () => {
  let root: string

  const yac = (...args: string[]) =>
    run(process.execPath, [BIN, ...args, '--root', root])

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'yac-cli-'))
    await yac('init', '--templates')
  })

  afterAll(async () => {
    await rm(root, { recursive: true, force: true })
  })

  describe('init', () => {
    it('writes the config, the templates and the skill with its docs', async () => {
      // Arrange
      const read = (file: string) => readFile(path.join(root, file), 'utf8')

      // Act
      const config = await read('yac.yaml')
      const template = await read('.yac/templates/enum/enum.hbs')
      const page = await read('.claude/skills/yac/docs/spec/model.md')

      // Assert
      expect(config).toBe('spec: v1\nlanguage: typescript\n')
      expect(template).toContain('path:')
      expect(page).toContain('title: model')
    })

    it('does not overwrite when run again', async () => {
      // Arrange
      const file = path.join(root, '.yac/templates/enum/enum.hbs')
      await writeFile(file, '// mine\n')

      // Act
      await yac('init', '--templates')

      // Assert
      expect(await readFile(file, 'utf8')).toBe('// mine\n')
    })
  })

  describe('check', () => {
    it('exits with 1 and the message, without a stack', async () => {
      // Arrange
      await writeFile(path.join(root, 'manifests/bad.yaml'), 'kind: nope\n')

      // Act
      const check = yac('check')

      // Assert
      await expect(check).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringMatching(/^manifests\/bad\.yaml:1: kind must be/),
      })
    })
  })
})
