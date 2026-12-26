import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { COMPANY, Sandbox } from '../../core/tests/sandbox.ts'

const SUBMODULE = path.join(import.meta.dirname, 'fixtures/submodule')

describe('TypeScript', () => {
  let sandbox: Sandbox

  beforeEach(async () => {
    sandbox = await Sandbox.create(COMPANY, SUBMODULE)
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  describe('submodule', () => {
    it('is written in a subfolder and imports across modules', async () => {
      // Arrange
      // Act
      await sandbox.project.sync()

      // Assert
      const entity = await sandbox.read(
        'src/modules/fiscal/nfe/entities/document/index.ts',
      )

      expect(entity).toContain(
        "import type { UserRole } from '../../../../users/enums/user-role'",
      )

      expect(entity).toContain("export * from './types'")
    })
  })

  describe('custom paths', () => {
    it('follows them in the imports', async () => {
      // Arrange
      await sandbox.write(
        '.yac/templates/enum/enum.hbs',
        '---\npath: src/shared/{{kebab name}}.enum.ts\n---\n',
      )

      await sandbox.write(
        '.yac/templates/model/types.hbs',
        '---\npath: src/types/{{modulePath}}/{{kebab name}}.ts\n---\n',
      )

      // Act
      await sandbox.project.sync()

      // Assert
      const entity = await sandbox.read(
        'src/modules/users/entities/user/index.ts',
      )

      const types = await sandbox.read('src/types/users/user.ts')
      expect(entity).toContain("export * from '../../../../types/users/user'")
      expect(types).toContain(
        "import type { UserRole } from '../../shared/user-role.enum'",
      )
    })
  })
})
