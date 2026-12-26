/** Values written as TypeScript source. */
export class Literals {
  static of(value: unknown): string {
    if (typeof value !== 'string') {
      return String(value)
    }

    const escaped = JSON.stringify(value).slice(1, -1)

    return `'${escaped.replaceAll('\\"', '"').replaceAll("'", "\\'")}'`
  }
}
