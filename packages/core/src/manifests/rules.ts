import type { NativeType } from '../spec/types.ts'

interface ValueRules {
  length?: number
  min_length?: number
  max_length?: number
  regex?: string
  min?: number
  max?: number
}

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
