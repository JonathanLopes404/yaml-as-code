import type { Field, NativeType } from '../spec/types.ts'
import { Rules } from './rules.ts'
import type { ValueRules } from './types.ts'

type Value = NonNullable<Field['default']>

/** Whether a `default` fits the type and the rules of its field. */
export class DefaultValue {
  static check(type: NativeType, value: Value, rules: ValueRules[]): string[] {
    if (type === 'date' || type === 'datetime') {
      return value === 'now' ? [] : ['the default of a date can only be `now`']
    }

    if (type === 'uuid') {
      return ['a uuid takes no default']
    }

    const expected = type === 'integer' ? 'number' : type

    if (typeof value !== expected) {
      const article = type === 'integer' ? 'an' : 'a'

      return [`the default must be ${article} ${type}`]
    }

    if (type === 'integer' && !Number.isInteger(value)) {
      return ['the default must be an integer']
    }

    return rules.flatMap((item) => Rules.accepts(value, item))
  }
}
