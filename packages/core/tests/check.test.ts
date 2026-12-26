import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sandbox } from './sandbox.ts'

const USER = 'manifests/users/models/user.yaml'

describe('Project', () => {
  let sandbox: Sandbox

  beforeEach(async () => {
    sandbox = await Sandbox.create()
  })

  afterEach(async () => {
    await sandbox.remove()
  })

  describe('check', () => {
    it('accepts the sample manifests', async () => {
      // Arrange
      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).resolves.toBeUndefined()
    })

    it.each([
      'UserRole',
      'users.UserRole',
      'enum.UserRole',
      'enum.users.UserRole',
    ])('resolves the reference %s', async (reference) => {
      // Arrange
      await sandbox.replace(USER, 'type: UserRole', `type: ${reference}`)

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).resolves.toBeUndefined()
    })

    it('resolves a reference to a submodule', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/companies/models/company.yaml',
        'module: companies',
        'module: companies.legal',
      )

      await sandbox.write(
        'manifests/companies/legal/index.yaml',
        'kind: module\nname: legal\ndescription: L.\nparent: companies\n',
      )

      await sandbox.replace(
        USER,
        'companies.Company',
        'companies.legal.Company',
      )

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).resolves.toBeUndefined()
    })

    it.each([
      ['fields: name\n    error: Nope', 'looked for error `Nope`'],
      ['fields: name\n    error: UserRole', 'is an enum'],
      ['name', 'unique'],
    ])('refuses the unique `%s`', async (entry, message) => {
      // Arrange
      await sandbox.replace(
        USER,
        'kind: model',
        `unique:\n  - ${entry}\nkind: model`,
      )

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(message)
    })

    it.each([
      [
        'manifests/users/index.yaml',
        'module `users` is not declared: write a manifest with `kind: module`, `name: users`',
      ],
      ['manifests/companies/index.yaml', 'module `companies` is not declared'],
    ])('refuses a module without %s', async (file, message) => {
      // Arrange
      await sandbox.delete(file)

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(message)
    })

    it.each([
      ['name: legal\nparent: nope', 'module `nope` is not declared'],
      ['name: companies.legal', 'a submodule names its `parent`'],
      ['name: users', 'module.users is already in'],
    ])('refuses the module `%s`', async (lines, message) => {
      // Arrange
      await sandbox.write(
        'manifests/other.yaml',
        `kind: module\ndescription: O.\n${lines}\n`,
      )

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(message)
    })

    it('lists what is in a module as its references', async () => {
      // Arrange
      // Act
      const users = await sandbox.project.references('module.users')

      // Assert
      expect(users).toContain('model.users.User')
    })

    it('refuses an error field that `Error` already has', async () => {
      // Arrange
      await sandbox.write(
        'manifests/users/errors/taken.yaml',
        'kind: error\nname: Taken\nmodule: users\ndescription: T.\nfields:\n  - name: message\n    description: M.\n    type: string\n',
      )

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow('already a property of `Error`')
    })

    it('looks for a plain name only in its own module', async () => {
      // Arrange
      await sandbox.replace(USER, 'companies.Company', 'Company')

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(
        'looked for model `Company` in module `users`',
      )
    })

    it('says what the reference is when the property takes another kind', async () => {
      // Arrange
      await sandbox.replace(USER, 'companies.Company', 'users.UserRole')

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(
        'is an enum, but this property accepts',
      )
    })

    it('reports every problem with its file and line', async () => {
      // Arrange
      await sandbox.replace(USER, 'type: UserRole', 'type: Nope')
      await sandbox.write('manifests/broken.yaml', 'kind: enum\n  name: [')

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(/manifests\/broken\.yaml:\d+:/)
      await expect(check).rejects.toThrow(/user\.yaml:15: `Nope` not found/)
    })

    it('does not report references to a manifest that failed', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/users/enums/user-role.yaml',
        'description: What',
        'descripton: What',
      )

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow('user-role.yaml')
      await expect(check).rejects.not.toThrow('not found')
    })

    it('rejects a custom field type named as a native type', async () => {
      // Arrange
      await sandbox.replace(
        'manifests/users/custom-field-types/person-name.yaml',
        'name: person_name',
        'name: uuid',
      )

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow('is the name of a native type')
    })

    it.each([
      ['primary_key: true', 'primary_key: false', 'exactly one field'],
      ['type: date', 'type: decimal', '`decimal` not found'],
      ['type: date', 'type: date\n    min: 1', 'min and max are for integer'],
      ['name: birthDate', 'name: companyId', 'is used twice'],
      ['module: users', 'module: ../../etc', 'must be a module in lowercase'],
    ])('rejects %s changed to %s', async (from, to, message) => {
      // Arrange
      await sandbox.replace(USER, from, to)

      // Act
      const check = sandbox.project.check()

      // Assert
      await expect(check).rejects.toThrow(message)
    })
  })

  describe('references', () => {
    it('lists what uses a resource', async () => {
      // Arrange
      // Act
      const users = await sandbox.project.references('enum.users.UserRole')

      // Assert
      expect(users).toEqual(['model.users.User'])
    })

    it('needs the full form', async () => {
      // Arrange
      // Act
      const references = sandbox.project.references('UserRole')

      // Assert
      await expect(references).rejects.toThrow('not found')
    })
  })
})
