import { createHash } from 'node:crypto'

export class Hash {
  /** The first 16 hex characters of the SHA-256 of a text. */
  static of(text: string): string {
    return createHash('sha256').update(text).digest('hex').slice(0, 16)
  }
}
