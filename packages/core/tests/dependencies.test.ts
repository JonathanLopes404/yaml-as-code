import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sandbox } from './sandbox.ts'

const names = (items: { name: string }[]) => items.map((item) => item.name)

describe('dependencies', () => {
  let sandbox: Sandbox

  const project = (dependencies: string[]) =>
    sandbox.write(
      'package.json',
      JSON.stringify({
        packageManager: 'pnpm@12.0.0',
        dependencies: Object.fromEntries(
          dependencies.map((name) => [name, '*']),
        ),
      }),
    )

  const installedByYac = (dependencies: string[]) =>
    sandbox.write(
      '.yac/state.json',
      JSON.stringify({
        version: 1,
        resources: {},
        conflicts: [],
        dependencies,
      }),
    )

  beforeEach(async () => {
    sandbox = await Sandbox.create()
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  it('asks for what the database needs only when there is one', async () => {
    // Arrange
    await project(['zod'])

    // Act
    const without = await sandbox.project.dependencies()
    await sandbox.replace(
      'yac.yaml',
      'typescript\n',
      'typescript\ndatabase: postgres\n',
    )

    const withDatabase = await sandbox.project.dependencies()

    // Assert
    expect(names(without.plan.install)).not.toContain('zod')
    expect(names(without.plan.install)).not.toContain('kysely')
    expect(names(withDatabase.plan.install)).toContain('kysely')
    expect(withDatabase.commands).toContainEqual([
      'pnpm',
      'add',
      'neverthrow@^8',
      'kysely@^0.29',
      'pg@^8',
    ])
  })

  it('removes only what yac installed and nothing imports', async () => {
    // Arrange
    await project(['kysely', 'pg', '@types/pg', 'lodash'])
    await installedByYac(['kysely', 'pg', '@types/pg'])
    await sandbox.write('src/db.ts', "import { Pool } from 'pg'\n")

    // Act
    const { plan } = await sandbox.project.dependencies()

    // Assert
    expect(plan.remove).toEqual(['kysely'])
    expect(plan.keep).toEqual([
      { name: 'pg', files: ['src/db.ts'] },
      { name: '@types/pg', files: ['src/db.ts'] },
    ])
  })

  it('does not remove what the project already had', async () => {
    // Arrange
    await project(['kysely'])

    // Act
    const { plan } = await sandbox.project.dependencies()

    // Assert
    expect(plan.remove).toEqual([])
  })

  it('removes with the sync what only its files imported', async () => {
    // Arrange
    await project(['kysely'])
    await sandbox.replace(
      'yac.yaml',
      'typescript\n',
      'typescript\ndatabase: postgres\n',
    )

    await sandbox.project.sync({ migration: false })
    await installedByYac(['kysely'])
    const state = JSON.parse(await sandbox.read('.yac/state.json'))
    await sandbox.project.sync({ migration: false })
    await sandbox.replace('yac.yaml', 'database: postgres\n', '')

    // Act
    const plan = await sandbox.project.plan()

    // Assert
    expect(state.dependencies).toEqual(['kysely'])
    expect(plan.dependencies.remove).toEqual(['kysely'])
  })
})
