/** Splits `CreateUser`, `create_user` or `create-user` into words. */
export class Naming {
  private static words(value: string): string[] {
    return value
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
      .split(/[\s._-]+/)
      .filter(Boolean)
      .map((word) => word.toLowerCase())
  }

  private static capitalize(word: string): string {
    return word.charAt(0).toUpperCase() + word.slice(1)
  }

  static pascal(value: string): string {
    return Naming.words(value).map(Naming.capitalize).join('')
  }

  static camel(value: string): string {
    const [first = '', ...rest] = Naming.words(value)

    return first + rest.map(Naming.capitalize).join('')
  }

  static kebab(value: string): string {
    return Naming.words(value).join('-')
  }

  static snake(value: string): string {
    return Naming.words(value).join('_')
  }

  /** `user` -> `users`, `category` -> `categories`, `box` -> `boxes`. */
  static plural(value: string): string {
    if (/[^aeiou]y$/.test(value)) {
      return `${value.slice(0, -1)}ies`
    }

    return /(s|x|z|ch|sh)$/.test(value) ? `${value}es` : `${value}s`
  }
}
