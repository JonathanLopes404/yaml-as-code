import type { ResultAsync } from 'neverthrow'

export const PasswordHasherToken = Symbol('PasswordHasher')

/** Turns a password into a hash that is safe to store. */
export interface PasswordHasher {
  /** Hash a password. */
  hash(input: string): ResultAsync<string, Error>
}
