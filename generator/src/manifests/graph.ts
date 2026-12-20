import { Naming } from '../naming'
import { DtoInheritance } from './dto-inheritance'
import { ManifestError } from './load'
import { Relationships, type ToMany } from './relationships'
import { RESPONSE_HELPERS } from './responses'
import type { Manifest, ManifestOf, Resource } from './types'
import { Unique } from './unique'

export const BUILTIN_TYPES = [
  'string',
  'text',
  'email',
  'integer',
  'decimal',
  'boolean',
  'date',
  'timestampz',
] as const

const TEXT_TYPES = ['string', 'text', 'email']
const USE_CASE_RESULTS = ['void', 'string', 'boolean']

/** A field of a DTO; a model field is the same without the DTO-only keys. */
export type Field = ManifestOf<'dto'>['fields'][number]
type Method = ManifestOf<'port'>['methods'][number]
type ControllerMethod = ManifestOf<'controller'>['methods'][number]

const isBuiltin = (type: string) =>
  (BUILTIN_TYPES as readonly string[]).includes(type)

/** All the manifests, with lookups and the checks between them. */
export class Graph {
  /** How DTOs inherit: `extends` and `omit`. */
  readonly dtos = new DtoInheritance(this)

  constructor(readonly resources: Resource[]) {}

  all<K extends Manifest['kind']>(kind: K): ManifestOf<K>[] {
    return this.resources
      .map((resource) => resource.manifest)
      .filter((manifest): manifest is ManifestOf<K> => manifest.kind === kind)
  }

  find<K extends Manifest['kind']>(
    kind: K,
    name: string,
  ): ManifestOf<K> | undefined {
    return this.all(kind).find((manifest) => manifest.name === name)
  }

  require<K extends Manifest['kind']>(kind: K, name: string): ManifestOf<K> {
    const found = this.find(kind, name)

    if (!found) {
      throw new ManifestError(`${kind} ${name} is not declared`)
    }

    return found
  }

  /** A built-in type, or a custom field type (which is one with rules). */
  isPlain(type: string): boolean {
    return isBuiltin(type) || this.find('custom_field_type', type) !== undefined
  }

  /** The enum named by a field type such as `user_role`, if there is one. */
  enumByType(type: string): ManifestOf<'enum'> | undefined {
    return this.all('enum').find((item) => Naming.snake(item.name) === type)
  }

  /**
   * The field with its custom field type expanded: the type becomes the
   * built-in one and the rules of the custom type fill in what the field does
   * not say. A size on the field (`length` or `max_length`) replaces the size
   * of the custom type.
   */
  resolveField(field: Field): Field {
    const custom = this.find('custom_field_type', field.type)

    if (!custom) {
      return field
    }

    const { length, max_length, min_length, regex, min, max } = custom
    const sized = field.length !== undefined || field.max_length !== undefined
    const inherited = {
      ...(sized ? {} : { length, max_length }),
      min_length,
      regex,
      min,
      max,
    }

    const defined = Object.fromEntries(
      Object.entries(inherited).filter(([, value]) => value !== undefined),
    )

    return { ...defined, ...field, type: custom.type }
  }

  /** Checks that every reference points at a manifest of the right kind. */
  validate(): void {
    const problems: string[] = []

    for (const resource of this.resources) {
      const label = `${resource.file} (${resource.manifest.name})`

      for (const problem of this.check(resource.manifest)) {
        problems.push(`${label}: ${problem}`)
      }
    }

    if (problems.length > 0) {
      throw new ManifestError(problems.join('\n'))
    }
  }

  private check(manifest: Manifest): string[] {
    switch (manifest.kind) {
      case 'model':
        return this.checkModel(manifest)
      case 'dto':
        return this.checkDto(manifest)
      case 'custom_field_type':
        return this.checkCustomType(manifest)
      case 'repository':
        return this.checkRepository(manifest)
      case 'port':
        return manifest.methods.flatMap((method) => this.checkMethod(method))
      case 'use_case':
        return this.checkUseCase(manifest)
      case 'query':
        return this.checkQuery(manifest)
      case 'controller':
        return this.checkController(manifest)
      default:
        return []
    }
  }

  private checkModel(manifest: ManifestOf<'model'>): string[] {
    const fields = manifest.fields.flatMap((field) => this.checkField(field))
    const taken = new Set(manifest.fields.map((field) => field.name))
    const many = Relationships.toMany(manifest).flatMap((item) =>
      this.checkJoin(manifest, item),
    )

    const relationships = Relationships.toOne(manifest).flatMap((item) => {
      const problems: string[] = []

      if (!this.find('model', item.model)) {
        problems.push(
          `relationship ${item.name}: ${item.model} is not a declared model`,
        )
      }

      if (taken.has(`${item.name}Id`)) {
        problems.push(
          `relationship ${item.name}: the field ${item.name}Id already exists`,
        )
      }

      taken.add(`${item.name}Id`)

      return problems
    })

    return [...fields, ...relationships, ...many, ...this.checkUnique(manifest)]
  }

  /** `unique` names fields or relationships to one record. */
  private checkUnique(manifest: ManifestOf<'model'>): string[] {
    const problems: string[] = []
    const names = Unique.names(manifest)
    const known = [
      ...manifest.fields.map((item) => item.name),
      ...Relationships.toOne(manifest).map((item) => item.name),
    ]

    for (const name of names) {
      if (!known.includes(name)) {
        problems.push(
          `unique ${name} is not a field nor a relationship to one record`,
        )
      }
    }

    if (new Set(names).size !== names.length) {
      problems.push('unique lists a name twice')
    }

    const error = Unique.error(manifest)

    if (error && !this.find('error', error)) {
      problems.push(`unique: error ${error} is not declared`)
    }

    return problems
  }

  private checkJoin(owner: ManifestOf<'model'>, item: ToMany): string[] {
    const [target] = item.model

    if (!this.find('model', target)) {
      return [`relationship ${item.name}: ${target} is not a declared model`]
    }

    if (target === owner.name) {
      return [
        `relationship ${item.name}: a model cannot have many of itself here`,
      ]
    }

    return []
  }

  private checkDto(manifest: ManifestOf<'dto'>): string[] {
    const inheritance = this.dtos.check(manifest)
    const fields = manifest.fields.flatMap((field) =>
      this.checkField(field, true),
    )

    return [...inheritance, ...fields]
  }

  private checkCustomType(manifest: ManifestOf<'custom_field_type'>): string[] {
    const own = isBuiltin(manifest.type)
      ? []
      : [`type "${manifest.type}" is not a built-in type`]

    return [...own, ...Graph.checkRules(manifest.name, manifest.type, manifest)]
  }

  private checkArray(field: Field): string[] {
    const label = `field ${field.name}`
    const item = field.items?.type

    if (!item) {
      return [`${label}: an array needs items.type`]
    }

    if (item === 'array') {
      return [`${label}: an array of arrays is not supported`]
    }

    const problems = this.checkField({
      name: field.name,
      description: field.description,
      type: item,
      required: true,
    })

    if (field.default !== undefined && !Array.isArray(field.default)) {
      problems.push(`${label}: the default of an array can only be []`)
    }

    if (
      field.min_items !== undefined &&
      field.max_items !== undefined &&
      field.min_items > field.max_items
    ) {
      problems.push(`${label}: min_items is above max_items`)
    }

    return problems
  }

  private checkField(original: Field, dto = false): string[] {
    if (original.type === 'array') {
      return dto
        ? this.checkArray(original)
        : [`field ${original.name}: an array is only valid in a DTO`]
    }

    if (
      original.items ||
      original.min_items !== undefined ||
      original.max_items !== undefined
    ) {
      return [
        `field ${original.name}: items, min_items and max_items are for array`,
      ]
    }

    const known =
      isBuiltin(original.type) ||
      this.enumByType(original.type) ||
      this.find('custom_field_type', original.type)

    if (!known) {
      return [
        `field ${original.name} has type "${original.type}", which is neither a built-in type, a custom field type nor an enum`,
      ]
    }

    const field = this.resolveField(original)

    return [
      ...Graph.checkRules(`field ${field.name}`, field.type, field),
      ...this.checkDefault(field),
    ]
  }

  /** The rules that only make sense for some types, and a valid pattern. */
  private static checkRules(
    label: string,
    type: string,
    rules: Partial<Field>,
  ): string[] {
    const problems: string[] = []
    const text = TEXT_TYPES.includes(type)

    if (rules.length !== undefined && rules.max_length !== undefined) {
      problems.push(`${label}: declare length or max_length, not both`)
    }

    const sizes = [rules.length, rules.min_length, rules.max_length]

    if (!text && sizes.some((size) => size !== undefined)) {
      problems.push(`${label}: sizes are for string, text and email`)
    }

    if (rules.regex !== undefined) {
      problems.push(...Graph.checkRegex(label, text, rules.regex))
    }

    const bounded = rules.min !== undefined || rules.max !== undefined

    if (type !== 'integer' && bounded) {
      problems.push(`${label}: min and max are for integer`)
    }

    return problems
  }

  private static checkRegex(label: string, text: boolean, regex: string) {
    const problems: string[] = []

    if (!text) {
      problems.push(`${label}: regex is for string, text and email`)
    }

    try {
      new RegExp(regex)
    } catch {
      problems.push(`${label}: regex /${regex}/ is not valid`)
    }

    return problems
  }

  private checkDefault(field: Field): string[] {
    const value = field.default

    if (value === undefined) {
      return []
    }

    const label = `field ${field.name}: default`
    const members = this.enumByType(field.type)?.values.map(
      (member) => member.value,
    )

    if (members) {
      return members.includes(String(value))
        ? []
        : [`${label} must be one of ${members.join(', ')}`]
    }

    const fits = typeof value === Graph.defaultType(field.type)

    return fits
      ? []
      : [
          `${label} ${JSON.stringify(value)} does not fit the type ${field.type}`,
        ]
  }

  /** What a default may be: dates have none. */
  private static defaultType(type: string): string {
    if (TEXT_TYPES.includes(type)) {
      return 'string'
    }

    if (type === 'integer') {
      return 'number'
    }

    if (type === 'boolean') {
      return 'boolean'
    }

    return 'nothing'
  }

  private checkMethod(method: Method): string[] {
    const problems: string[] = []
    const { input, output } = method
    const label = `method ${method.name}`

    if (output === 'callback_result') {
      return this.checkErrors(label, 'errors' in method ? method.errors : [])
    }

    if (typeof input === 'string' && !this.find('dto', input)) {
      problems.push(`${label}: input ${input} is not a declared dto`)
    }

    if (typeof input === 'object' && !this.isPlain(input.type)) {
      problems.push(
        `${label}: input type "${input.type}" is not a built-in type nor a custom field type`,
      )
    }

    if (output === 'void') {
      return problems
    }

    const known =
      output.success === 'void' ||
      this.isPlain(output.success) ||
      this.find('model', output.success)

    if (!known) {
      problems.push(
        `${label} has output "${output.success}", which is neither a built-in type, a custom field type, void nor a model`,
      )
    }

    return [...problems, ...this.checkErrors(label, output.errors)]
  }

  private checkErrors(label: string, errors: string[]): string[] {
    return errors
      .filter((error) => !this.find('error', error))
      .map((error) => `${label}: error ${error} is not declared`)
  }

  private checkRepository(manifest: ManifestOf<'repository'>): string[] {
    const missing = this.find('model', manifest.model)
      ? []
      : [`model ${manifest.model} is not declared`]

    const methods = manifest.methods.flatMap((method) =>
      this.checkMethod(method),
    )

    return [...missing, ...methods]
  }

  private checkUseCase(manifest: ManifestOf<'use_case'>): string[] {
    const problems: string[] = []

    if (!this.find('dto', manifest.input)) {
      problems.push(`input ${manifest.input} is not a declared dto`)
    }

    const success = manifest.output.success

    if (!USE_CASE_RESULTS.includes(success) && !this.isPlain(success)) {
      problems.push(
        `success must be one of ${USE_CASE_RESULTS.join(', ')} or a custom field type`,
      )
    }

    for (const error of manifest.output.errors) {
      if (!this.find('error', error)) {
        problems.push(`error ${error} is not declared`)
      }
    }

    for (const dependency of manifest.dependencies) {
      const declared =
        this.find('repository', dependency) ?? this.find('port', dependency)

      if (!declared) {
        problems.push(`dependency ${dependency} is not a repository or a port`)
      }
    }

    return problems
  }

  private checkQuery(manifest: ManifestOf<'query'>): string[] {
    const problems: string[] = []
    const { input, output } = manifest

    if (typeof input === 'string' && !this.find('dto', input)) {
      problems.push(`input ${input} is not a declared dto`)
    }

    if (typeof input === 'object' && !this.isPlain(input.type)) {
      problems.push(
        `input type "${input.type}" is not a built-in type nor a custom field type`,
      )
    }

    if (
      !this.find('dto', output.success) &&
      !this.find('model', output.success)
    ) {
      problems.push(`output ${output.success} is neither a dto nor a model`)
    }

    for (const error of output.errors) {
      if (!this.find('error', error)) {
        problems.push(`error ${error} is not declared`)
      }
    }

    return problems
  }

  /** The use case or query a method calls; `custom` is written by hand. */
  handlerOf(name: string) {
    const useCase = this.find('use_case', name)

    if (useCase) {
      return { kind: 'use_case' as const, manifest: useCase }
    }

    const query = this.find('query', name)

    return query ? { kind: 'query' as const, manifest: query } : undefined
  }

  /**
   * Whether a DTO is read from a query string, itself or through a DTO that
   * extends it: its numbers arrive as text.
   */
  isQueryDto(name: string): boolean {
    return this.all('controller').some((controller) =>
      controller.methods.some(
        (method) =>
          method.schema.query !== undefined &&
          this.dtos.reaches(method.schema.query, name),
      ),
    )
  }

  private checkController(manifest: ManifestOf<'controller'>): string[] {
    const problems: string[] = []

    for (const method of manifest.methods) {
      problems.push(...this.checkRequest(method))
      problems.push(...this.checkHandler(method))

      const statuses = Object.keys(method.responses)

      if (statuses.filter((status) => status.startsWith('2')).length !== 1) {
        problems.push(`${method.name}: declare exactly one 2xx response`)
      }

      for (const status of statuses) {
        if (!RESPONSE_HELPERS[status]) {
          problems.push(
            `${method.name}: status ${status} has no response helper (use ${Object.keys(RESPONSE_HELPERS).join(', ')})`,
          )
        }
      }

      for (const response of Object.values(method.responses)) {
        for (const error of response.errors) {
          if (!this.find('error', error)) {
            problems.push(`${method.name}: error ${error} is not declared`)
          }
        }
      }
    }

    return problems
  }

  private checkRequest(method: ControllerMethod): string[] {
    const { body, query, params = {} } = method.schema
    const problems: string[] = []

    for (const [slot, name] of [
      ['body', body],
      ['query', query],
    ] as const) {
      if (name !== undefined && !this.find('dto', name)) {
        problems.push(`${method.name}: ${slot} ${name} is not a dto`)
      }
    }

    for (const [name, type] of Object.entries(params)) {
      if (!this.isPlain(type)) {
        problems.push(
          `${method.name}: param ${name} has type "${type}", which is not a built-in type nor a custom field type`,
        )
      }

      if (!method.route.includes(`:${name}`)) {
        problems.push(`${method.name}: route has no :${name}`)
      }
    }

    const queryDto = query && this.find('dto', query)
    const fields = queryDto ? this.dtos.fields(queryDto) : []

    for (const field of fields.filter((item) => item.type === 'boolean')) {
      problems.push(
        `${method.name}: query field ${field.name} is a boolean, which a query string cannot carry`,
      )
    }

    return problems
  }

  private checkHandler(method: ControllerMethod): string[] {
    if (method.handler === 'custom') {
      return []
    }

    const handler = this.handlerOf(method.handler)

    if (!handler) {
      return [
        `${method.name}: handler ${method.handler} is not a use case or a query (or "custom")`,
      ]
    }

    const given = Object.keys(method.schema.params ?? {}).length
    const takes = handler.manifest.input

    if (
      takes === undefined &&
      (given > 0 || method.schema.body || method.schema.query)
    ) {
      return [
        `${method.name}: ${method.handler} takes no input, but the request has some`,
      ]
    }

    const alone = given === 1 && !method.schema.body && !method.schema.query

    if (typeof takes === 'object' && !alone) {
      return [
        `${method.name}: ${method.handler} takes a ${takes.type}, so the request must be one route param and nothing else`,
      ]
    }

    return []
  }
}
