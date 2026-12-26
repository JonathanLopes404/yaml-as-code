import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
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

  /** `yac` always runs in `root`; this is for a project of its own. */
  const init = (project: string) =>
    run(process.execPath, [BIN, 'init', '--no-install', '--root', project])

  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'yac-cli-'))
    await yac('init', '--templates', '--no-install')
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
      expect(config).toBe(
        'spec: v1\nlanguage: typescript\ndatabase: postgres\n',
      )

      expect(template).toContain('path:')
      expect(page).toContain('title: model')
    })

    it('does not overwrite when run again', async () => {
      // Arrange
      const file = path.join(root, '.yac/templates/enum/enum.hbs')
      await writeFile(file, '// mine\n')

      // Act
      await yac('init', '--templates', '--no-install')

      // Assert
      expect(await readFile(file, 'utf8')).toBe('// mine\n')
    })
  })

  describe('init in a project with agent instructions', () => {
    it('adds to them once, and keeps what they had', async () => {
      // Arrange
      const project = await mkdtemp(path.join(tmpdir(), 'yac-agents-'))
      const read = (file: string) => readFile(path.join(project, file), 'utf8')
      await writeFile(path.join(project, 'AGENTS.md'), '# Mine\n')
      await writeFile(path.join(project, 'CLAUDE.md'), 'Be brief.\n')

      // Act
      await init(project)
      await init(project)

      // Assert
      const agents = await read('AGENTS.md')
      expect(agents.startsWith('# Mine\n\n## YAML as Code\n')).toBe(true)
      expect(agents.match(/## YAML as Code/g)).toHaveLength(1)
      expect(await read('CLAUDE.md')).toBe('Be brief.\n\n@AGENTS.md\n')
      expect(await read('.claude/rules/generated-code.md')).toContain('paths:')
      await rm(project, { recursive: true, force: true })
    })

    it('leaves a CLAUDE.md that links to AGENTS.md alone', async () => {
      // Arrange
      const project = await mkdtemp(path.join(tmpdir(), 'yac-agents-'))
      await writeFile(path.join(project, 'AGENTS.md'), '# Mine\n')
      await symlink('AGENTS.md', path.join(project, 'CLAUDE.md'))

      // Act
      await init(project)

      // Assert
      const agents = await readFile(path.join(project, 'AGENTS.md'), 'utf8')
      expect(agents).not.toContain('@AGENTS.md')
      await rm(project, { recursive: true, force: true })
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
