/** Splits `CreateUserDTO`, `create_user` or `create-user` into words. */
function words(value: string): string[] {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.toLowerCase())
}

const capitalize = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1)

export class Naming {
  static pascal(value: string): string {
    return words(value).map(capitalize).join('')
  }

  static camel(value: string): string {
    const [first = '', ...rest] = words(value)

    return first + rest.map(capitalize).join('')
  }

  static kebab(value: string): string {
    return words(value).join('-')
  }

  static snake(value: string): string {
    return words(value).join('_')
  }

  static sentence(value: string): string {
    return capitalize(words(value).join(' '))
  }

  /** `User` -> `users`, `Category` -> `categories`. */
  /** The name Postgres gives the constraint: `users_email_key`. */
  static uniqueConstraint(table: string, columns: string[]): string {
    return `${table}_${columns.join('_')}_key`
  }

  static table(modelName: string): string {
    const snake = Naming.snake(modelName)

    return snake.endsWith('y') ? `${snake.slice(0, -1)}ies` : `${snake}s`
  }

  /** `tags` -> `tag`, `categories` -> `category`. */
  static singular(value: string): string {
    if (value.endsWith('ies')) {
      return `${value.slice(0, -3)}y`
    }

    return value.endsWith('s') ? value.slice(0, -1) : value
  }

  /** `CreateUserDTO` -> `CreateUser` (removes a closing suffix). */
  static strip(value: string, suffix: string): string {
    return value.endsWith(suffix) ? value.slice(0, -suffix.length) : value
  }
}
