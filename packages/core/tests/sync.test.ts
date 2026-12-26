import { symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sandbox } from './sandbox.ts'

const USER = 'manifests/users/models/user.yaml'
const ENTITY = 'src/modules/users/entities/user/index.ts'
const ENUM = 'src/modules/users/enums/user-role.ts'
const ENUM_MANIFEST = 'manifests/users/enums/user-role.yaml'
const MOVED = 'src/domain/user.ts'
const MOVE_TEMPLATE = '.yac/templates/model/entity.hbs'

describe('Project', () => {
  let sandbox: Sandbox

  beforeEach(async () => {
    sandbox = await Sandbox.create()
    await sandbox.project.sync()
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  const editEntity = () =>
    sandbox.replace(
      ENTITY,
      '  /** A new User',
      '  isAdult() {\n    return true\n  }\n\n  /** A new User',
    )

  const moveEntity = () =>
    sandbox.write(
      MOVE_TEMPLATE,
      '---\npath: src/domain/{{kebab name}}.ts\n---\n',
    )

  const addField = () =>
    sandbox.replace(
      USER,
      'relationships:',
      '  - name: nickname\n    description: Short name.\n    type: string\nrelationships:',
    )

  describe('plan', () => {
    it('has nothing to do right after a sync', async () => {
      // Arrange
      // Act
      const plan = await sandbox.project.plan()

      // Assert
      expect(plan.hasChanges).toBe(false)
    })

    it('writes nothing', async () => {
      // Arrange
      await addField()

      // Act
      const plan = await sandbox.project.plan()

      // Assert
      expect(plan.hasChanges).toBe(true)
      expect(await sandbox.read(ENTITY)).not.toContain('nickname')
    })
  })

  describe('sync', () => {
    it('keeps my edits when the manifest changes', async () => {
      // Arrange
      await editEntity()
      await addField()

      // Act
      await sandbox.project.sync()

      // Assert
      const entity = await sandbox.read(ENTITY)
      expect(entity).toContain('isAdult')
      expect(entity).toContain('get nickname(): string')
    })

    it('stops on a conflict until it is resolved', async () => {
      // Arrange
      await sandbox.replace(ENUM, 'What a user may do.', 'My words.')
      await sandbox.replace(ENUM_MANIFEST, 'What a user may do.', 'New words.')

      // Act
      const plan = await sandbox.project.sync()
      const again = sandbox.project.sync()

      // Assert
      expect(plan.next.conflicts).toEqual([ENUM])
      await expect(again).rejects.toThrow('Resolve the conflicts first')
    })

    it('refuses a file it does not manage, unless forced', async () => {
      // Arrange
      await sandbox.delete('.yac')

      await sandbox.write(ENUM, 'mine\n')

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('does not manage')
      expect(await sandbox.read(ENUM)).toBe('mine\n')
      await sandbox.project.sync({ force: true })
      expect(await sandbox.read(ENUM)).toContain('export enum UserRole')
    })

    it('moves a file with my edits when its path changes', async () => {
      // Arrange
      await editEntity()
      await moveEntity()

      // Act
      await sandbox.project.sync()

      // Assert
      expect(await sandbox.exists(ENTITY)).toBe(false)
      const entity = await sandbox.read(MOVED)
      expect(entity).toContain('isAdult')
      expect(entity).toContain("from '../modules/users/entities/user/types'")
      expect((await sandbox.project.plan()).hasChanges).toBe(false)
    })

    it('leaves the old file when there is no base to move it with', async () => {
      // Arrange
      await editEntity()
      await sandbox.delete(`.yac/base/${ENTITY}`)
      await sandbox.write('src/domain/user.ts', 'mine\n')
      await sandbox.write('.yac/base/src/domain/user.ts', 'older\n')
      await moveEntity()

      // Act
      const plan = await sandbox.project.sync()

      // Assert
      expect(plan.next.conflicts).toEqual(['src/domain/user.ts'])
      expect(await sandbox.read(ENTITY)).toContain('isAdult')
    })

    it('does not move over a file that is already there', async () => {
      // Arrange
      await sandbox.write(MOVED, 'mine\n')
      await moveEntity()

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('does not manage')
      expect(await sandbox.read(MOVED)).toBe('mine\n')
    })

    it('deletes the files of a removed manifest and keeps edited ones', async () => {
      // Arrange
      await editEntity()
      await sandbox.delete(USER)

      // Act
      await sandbox.project.sync()

      // Assert
      expect(await sandbox.exists(ENTITY)).toBe(true)
      expect(
        await sandbox.exists('src/modules/users/entities/user/types.ts'),
      ).toBe(false)
    })

    it('keeps a file whose base copy is gone', async () => {
      // Arrange
      await sandbox.delete('.yac/base')
      await sandbox.delete(ENUM_MANIFEST)
      await sandbox.delete(USER)

      // Act
      await sandbox.project.sync()

      // Assert
      expect(await sandbox.exists(ENUM)).toBe(true)
    })

    it('stops on a damaged state instead of starting over', async () => {
      // Arrange
      await sandbox.write('.yac/state.json', '{')

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('state.json is damaged')
    })

    it('deletes nothing when manifests/ is missing', async () => {
      // Arrange
      await sandbox.delete('manifests')

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('no manifests/ folder')
      expect(await sandbox.exists(ENUM)).toBe(true)
    })
  })

  describe('templates', () => {
    it('uses the body of a custom template and keeps the default path', async () => {
      // Arrange
      await sandbox.write('.yac/templates/enum/enum.hbs', '// {{name}}\n')

      // Act
      await sandbox.project.sync()

      // Assert
      expect(await sandbox.read(ENUM)).toBe('// UserRole\n')
    })

    it.each([
      '../outside.ts',
      '/tmp/outside.ts',
      '.git/hooks/pre-commit',
      '.yac/state.json',
    ])('refuses the path %s', async (file) => {
      // Arrange
      await sandbox.write(
        '.yac/templates/enum/enum.hbs',
        `---\npath: "${file}"\n---\n`,
      )

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('not a valid path')
    })

    it('refuses a link that leaves the project', async () => {
      // Arrange
      await symlink(tmpdir(), path.join(sandbox.root, 'out'))
      await sandbox.write(MOVE_TEMPLATE, '---\npath: out/user.ts\n---\n')

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('link out of the project')
    })

    it('refuses two files in one path', async () => {
      // Arrange
      await sandbox.write(MOVE_TEMPLATE, '---\npath: src/same.ts\n---\n')

      // Act
      const sync = sandbox.project.sync()

      // Assert
      await expect(sync).rejects.toThrow('written by both')
    })

    it('rejects a template nobody uses', async () => {
      // Arrange
      await sandbox.write('.yac/templates/model/entty.hbs', 'x')

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow('Unknown template')
    })
  })
})
