import { randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import { toError } from '@core/helpers/errors'
import type { PasswordHasher } from '@core/ports/password-hasher'
import { ResultAsync } from 'neverthrow'
import { injectable } from 'tsyringe'
import { KEY_LENGTH, SALT_LENGTH } from './consts'

/** Hashes passwords with scrypt, from `node:crypto`: `<salt>:<key>` in hex. */
@injectable()
export class ScryptPasswordHasher implements PasswordHasher {
  private static readonly deriveKey = promisify(scrypt)

  hash(password: string): ResultAsync<string, Error> {
    return ResultAsync.fromPromise(this.derive(password), toError)
  }

  private async derive(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH)
    const key = (await ScryptPasswordHasher.deriveKey(
      password,
      salt,
      KEY_LENGTH,
    )) as Buffer

    return `${salt.toString('hex')}:${key.toString('hex')}`
  }
}
