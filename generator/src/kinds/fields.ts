import type { Field, Graph } from '../manifests/graph'
import { Relationships, type ToOne } from '../manifests/relationships'
import type { ManifestOf } from '../manifests/types'
import { Unique } from '../manifests/unique'
import { Naming } from '../naming'
import { Layout } from './layout'

type Relationship = ToOne

export interface EnumRef {
  name: string
  spec: string
  firstMember: string
}

export interface FieldInfo {
  name: string
  column: string
  description: string
  tsType: string
  nullable: boolean
  /** The zod expression of a DTO field. */
  zod: string
  /** The column type of the migration. */
  sql: string
  enumRef?: EnumRef
  /** The table a foreign key points at. */
  references?: { schema: string; table: string; column: string }
  /** A value for the generated tests, as TypeScript source. */
  sample: string
}

interface Builtin {
  ts: string
  zod: string
  sql: string
  sample: string
}

const BUILTINS: Record<string, Builtin> = {
  string: {
    ts: 'string',
    zod: 'z.string()',
    sql: 'varchar',
    sample: "'sample'",
  },
  text: {
    ts: 'string',
    zod: 'z.string()',
    sql: 'text',
    sample: "'sample text'",
  },
  email: {
    ts: 'string',
    zod: 'z.email()',
    sql: 'varchar',
    sample: "'user@example.com'",
  },
  integer: { ts: 'number', zod: 'z.int()', sql: 'integer', sample: '1' },
  decimal: {
    ts: 'string',
    zod: 'z.string().regex(/^\\d+(\\.\\d{1,2})?$/)',
    sql: 'numeric(12, 2)',
    sample: "'10.50'",
  },
  boolean: {
    ts: 'boolean',
    zod: 'z.boolean()',
    sql: 'boolean',
    sample: 'true',
  },
  date: {
    ts: 'Date',
    zod: 'z.coerce.date()',
    sql: 'date',
    sample: "new Date('2026-01-01')",
  },
  timestampz: {
    ts: 'Date',
    zod: 'z.coerce.date()',
    sql: 'timestamptz',
    sample: "new Date('2026-01-01T12:00:00Z')",
  },
}

/** A text without a size of its own gets this one, in the schema and the column. */
const DEFAULT_LENGTH = 255

/** Turns the `type` of a manifest field into everything a template needs. */
export class FieldMapper {
  constructor(private readonly graph: Graph) {}

  /** The fields of a model, then the foreign keys of its relationships. */
  model(model: ManifestOf<'model'>): FieldInfo[] {
    return [
      ...model.fields.map((field) => this.describe(field)),
      ...Relationships.toOne(model).map((item) => this.relationship(item)),
    ]
  }

  private relationship(item: Relationship): FieldInfo {
    const target = this.graph.require('model', item.model)
    const verb = item.type === 'has' ? 'has' : 'belongs to'

    return {
      name: `${item.name}Id`,
      column: `${Naming.snake(item.name)}_id`,
      description: `The ${Naming.sentence(item.model).toLowerCase()} it ${verb}.`,
      tsType: 'number',
      nullable: item.required === false,
      zod: 'z.int().positive()',
      sql: 'integer',
      sample: '1',
      ...(item.strict && {
        references: {
          schema: target.module,
          table: Naming.table(target.name),
          column: 'id',
        },
      }),
    }
  }

  /** The column of each name a model's `unique` may use, in its order. */
  uniqueColumns(model: ManifestOf<'model'>): string[] {
    const named = new Map<string, string>([
      ...model.fields.map(
        (field) => [field.name, Naming.snake(field.name)] as const,
      ),
      ...Relationships.toOne(model).map(
        (item) => [item.name, this.relationship(item).column] as const,
      ),
    ])

    return Unique.names(model).map((name) => named.get(name) ?? name)
  }

  describe(original: Field, fromQuery = false): FieldInfo {
    if (original.type === 'array') {
      return this.array(original, fromQuery)
    }

    const field = this.graph.resolveField(original)
    const hasDefault = field.default !== undefined
    const nullable = !field.required && !hasDefault
    const base = {
      name: field.name,
      column: Naming.snake(field.name),
      description: field.description,
      nullable,
    }

    const enumManifest = this.graph.enumByType(field.type)

    if (enumManifest) {
      const enumRef = {
        name: enumManifest.name,
        spec: Layout.spec(Layout.enum(enumManifest.module, enumManifest.name)),
        firstMember: `${enumManifest.name}.${enumManifest.values[0]?.name ?? ''}`,
      }

      const member = enumManifest.values.find(
        (value) => value.value === field.default,
      )

      const literal = member && `${enumManifest.name}.${member.name}`

      return {
        ...base,
        tsType: enumManifest.name,
        zod: FieldMapper.finish(`z.enum(${enumManifest.name})`, field, literal),
        sql: `${enumManifest.module}.${Naming.snake(enumManifest.name)}`,
        enumRef,
        sample: enumRef.firstMember,
      }
    }

    const builtin = BUILTINS[field.type]

    if (!builtin) {
      throw new Error(`Unknown field type ${field.type}`)
    }

    return {
      ...base,
      tsType: builtin.ts,
      zod: FieldMapper.finish(
        FieldMapper.zod(field, builtin, fromQuery),
        field,
      ),
      sql: FieldMapper.sql(field, builtin),
      sample: builtin.sample,
    }
  }

  /** `type: array`: the item described on its own, then wrapped in a list. */
  private array(field: Field, fromQuery: boolean): FieldInfo {
    const item = this.describe(
      {
        name: field.name,
        description: field.description,
        type: field.items?.type ?? 'string',
        required: true,
      },
      fromQuery,
    )

    const min = field.min_items === undefined ? '' : `.min(${field.min_items})`
    const max = field.max_items === undefined ? '' : `.max(${field.max_items})`
    const hasDefault = field.default !== undefined

    return {
      ...item,
      nullable: !field.required && !hasDefault,
      description: field.description,
      tsType: `${item.tsType}[]`,
      zod: FieldMapper.finish(`z.array(${item.zod})${min}${max}`, field),
      sql: 'jsonb',
      sample: `[${item.sample}]`,
    }
  }

  /** TypeScript type of a method parameter or return value. */
  tsType(type: string): string {
    const plain = this.graph.find('custom_field_type', type)?.type ?? type

    return BUILTINS[plain]?.ts ?? type
  }

  private static isText(type: string): boolean {
    return type === 'string' || type === 'text' || type === 'email'
  }

  /** A route param: it arrives as text, so numbers and dates are coerced. */
  paramZod(type: string): string {
    const field = { name: 'param', description: 'A route param.', type }

    return this.describe({ ...field, required: true }, true).zod
  }

  private static zod(
    field: Field,
    builtin: Builtin,
    fromQuery: boolean,
  ): string {
    if (field.type === 'integer') {
      const base = fromQuery ? 'z.coerce.number().int()' : builtin.zod
      const min = field.min === undefined ? '' : `.min(${field.min})`
      const max = field.max === undefined ? '' : `.max(${field.max})`

      return `${base}${min}${max}`
    }

    if (!FieldMapper.isText(field.type)) {
      return builtin.zod
    }

    const regex = field.regex
      ? `.regex(/${field.regex.replace(/(?<!\\)\//g, '\\/')}/)`
      : ''

    return `${builtin.zod}${FieldMapper.size(field)}${regex}`
  }

  /** `.length(n)`, or `.min(n)` and `.max(n)`; a string or e-mail is capped. */
  private static size(field: Field): string {
    if (field.length !== undefined) {
      return `.length(${field.length})`
    }

    const min = field.min_length ? `.min(${field.min_length})` : ''
    const capped = field.type !== 'text' || field.max_length !== undefined
    const max = capped ? `.max(${field.max_length ?? DEFAULT_LENGTH})` : ''

    return `${min}${max}`
  }

  private static sql(field: Field, builtin: Builtin): string {
    if (field.type !== 'string' && field.type !== 'email') {
      return builtin.sql
    }

    return `varchar(${field.length ?? field.max_length ?? DEFAULT_LENGTH})`
  }

  /** Adds the default, or `null` for an optional field without one. */
  private static finish(
    expression: string,
    field: Field,
    enumLiteral?: string,
  ): string {
    if (field.default !== undefined) {
      return `${expression}.default(${enumLiteral ?? FieldMapper.literal(field.default)})`
    }

    return field.required
      ? expression
      : `${expression}.nullable().default(null)`
  }

  private static literal(
    value: string | number | boolean | readonly unknown[],
  ): string {
    if (Array.isArray(value)) {
      return '[]'
    }

    return typeof value === 'string'
      ? `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
      : String(value)
  }
}
