import type { NativeType } from '../spec/types.ts'
import type { ValueRules } from './types.ts'

export class Rules {
  /** `type` is undefined for an enum, which accepts no rule. */
  static check(type: NativeType | undefined, rules: ValueRules): string[] {
    const { length, min_length, max_length, regex, min, max } = rules
    const problems: string[] = []
    const sized = [length, min_length, max_length].some((v) => v !== undefined)

    if (type !== 'string' && (sized || regex !== undefined)) {
      problems.push('length, min_length, max_length and regex are for string')
    }

    if (type !== 'integer' && (min !== undefined || max !== undefined)) {
      problems.push('min and max are for integer')
    }

    if (length !== undefined && (min_length ?? max_length) !== undefined) {
      problems.push('use length, or min_length and max_length, not both')
    }

    if (Rules.inverted(min_length, max_length)) {
      problems.push('min_length is above max_length')
    }

    if (Rules.inverted(min, max)) {
      problems.push('min is above max')
    }

    if (regex !== undefined && !Rules.compiles(regex)) {
      problems.push(`regex /${regex}/ is not valid`)
    }

    return problems
  }

  /** The rules a value breaks. */
  static accepts(
    value: string | number | boolean,
    rules: ValueRules,
  ): string[] {
    const { length, min_length, max_length, regex, min, max } = rules
    const problems: string[] = []

    if (typeof value === 'string') {
      const size = [...value].length

      if (
        (length !== undefined && size !== length) ||
        (min_length !== undefined && size < min_length) ||
        (max_length !== undefined && size > max_length)
      ) {
        problems.push('the default has the wrong length')
      }

      if (
        regex !== undefined &&
        Rules.compiles(regex) &&
        !new RegExp(regex).test(value)
      ) {
        problems.push('the default does not match the regex')
      }
    }

    if (
      typeof value === 'number' &&
      ((min !== undefined && value < min) || (max !== undefined && value > max))
    ) {
      problems.push('the default is out of range')
    }

    return problems
  }

  private static inverted(low?: number, high?: number): boolean {
    return low !== undefined && high !== undefined && low > high
  }

  private static compiles(regex: string): boolean {
    try {
      new RegExp(regex)

      return true
    } catch {
      return false
    }
  }
}
