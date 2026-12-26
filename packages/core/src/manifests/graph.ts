import { DatabaseNames } from '../database/names.ts'
import { CheckError } from '../errors.ts'
import { KEY_TYPES, KINDS, NATIVE_TYPES } from '../spec/consts.ts'
import type { Field, Kind, Model, NativeType } from '../spec/types.ts'
import type { Diagnostic } from '../types.ts'
import { DtoChecks } from './dto.ts'
import { ManifestLoader } from './load.ts'
import { ModuleChecks } from './modules.ts'
import { OperationChecks } from './operations.ts'
import { References } from './references.ts'
import { Relations } from './relations.ts'
import { Rules } from './rules.ts'
import type { FieldType, Loaded, Resource, ValueRules } from './types.ts'
import { DefaultValue } from './values.ts'

/** The valid manifests of a project and how they point at each other. */
export class Graph {
  private readonly byId = new Map<string, Resource>()
  /** For each resource, the ids it references. */
  private readonly uses = new Map<string, Set<string>>()
  private readonly diagnostics: Diagnostic[]
  private readonly broken: Set<string>

  private constructor(loaded: Loaded) {
    this.diagnostics = [...loaded.diagnostics]
    this.broken = loaded.broken

    for (const resource of loaded.resources) {
      const first = this.byId.get(resource.id)

      if (first) {
        this.report(resource, [], `${resource.id} is already in ${first.file}`)
      } else {
        this.byId.set(resource.id, resource)
      }
    }
  }

  /** Loads and checks a project; throws a `CheckError` with every problem. */
  static async load(root: string): Promise<Graph> {
    const graph = new Graph(await ManifestLoader.load(root))

    ModuleChecks.check(graph)

    for (const resource of graph.byId.values()) {
      graph.check(resource)
    }

    graph.inherit()
    graph.checkDatabaseNames()

    if (graph.diagnostics.length > 0) {
      throw new CheckError(graph.diagnostics)
    }

    return graph
  }

  get resources(): Resource[] {
    return [...this.byId.values()]
  }

  get(id: string): Resource | undefined {
    return this.byId.get(id)
  }

  /** The resources that reference `id` directly, sorted. */
  referencesTo(id: string): string[] {
    return [...this.uses]
      .filter(([, ids]) => ids.has(id))
      .map(([user]) => user)
      .sort()
  }

  /** What the `type` of a field of `from` means. The graph must be valid. */
  fieldType(from: Resource, type: string): FieldType {
    if (Graph.isNative(type)) {
      return { form: 'native', type }
    }

    const found = this.lookup(from, type, ['custom_field_type', 'enum'])

    if (found?.manifest.kind === 'custom_field_type') {
      return { form: 'custom', type: found.manifest.type, resource: found }
    }

    if (!found) {
      throw new Error(`${type} was not checked`)
    }

    return { form: 'enum', resource: found }
  }

  /** The model a relationship of `from` points at. */
  model(from: Resource, text: string): Resource {
    const found = this.lookup(from, text, ['model'])

    if (!found) {
      throw new Error(`${text} was not checked`)
    }

    return found
  }

  primaryKey(model: Resource): { field: Field; type: NativeType } {
    const field = (model.manifest as Model).fields.find(
      (item) => item.primary_key,
    )

    const resolved = field && this.fieldType(model, field.type)

    if (!field || !resolved || resolved.form === 'enum') {
      throw new Error(`${model.id} was not checked`)
    }

    return { field, type: resolved.type }
  }

  static isNative(type: string): type is NativeType {
    return (NATIVE_TYPES as readonly string[]).includes(type)
  }

  lookup(from: Resource, text: string, accepted: Kind[]): Resource | undefined {
    return this.matches(from, text, accepted)[0]
  }

  /** Every resource a reference may mean, one for each kind at most. */
  private matches(from: Resource, text: string, accepted: Kind[]): Resource[] {
    const reference = References.parse(text, from.module)
    const kinds = reference.kind ? [reference.kind] : accepted

    return kinds
      .filter((kind) => accepted.includes(kind))
      .map((kind) =>
        this.byId.get(`${kind}.${reference.module}.${reference.name}`),
      )
      .filter((found) => found !== undefined)
  }

  report(resource: Resource, path: PropertyKey[], message: string) {
    this.diagnostics.push({
      file: resource.file,
      line: resource.lineOf(path),
      message,
    })
  }

  use(from: Resource, id: string): void {
    const ids = this.uses.get(from.id) ?? new Set<string>()
    this.uses.set(from.id, ids.add(id))
  }

  /** Whether the manifest of `id` exists but did not pass. */
  isBroken(id: string): boolean {
    return this.broken.has(id)
  }

  /** Resolves a reference and records it, or reports why it cannot. */
  resolve(
    from: Resource,
    path: PropertyKey[],
    text: string,
    accepted: Kind[],
  ): Resource | undefined {
    const [found, ...others] = this.matches(from, text, accepted)

    if (found && others.length > 0) {
      const options = [found, ...others]
        .map((item) => `\`${item.kind}.${text}\``)
        .join(' or ')

      this.report(from, path, `\`${text}\` is ambiguous: write ${options}`)

      return undefined
    }

    if (found) {
      this.use(from, found.id)

      return found
    }

    const reference = References.parse(text, from.module)
    const target = `${reference.module}.${reference.name}`

    if (KINDS.some((kind) => this.broken.has(`${kind}.${target}`))) {
      return undefined
    }

    const other = KINDS.find((kind) => this.byId.has(`${kind}.${target}`))
    const expected = accepted.join(' or ')

    const article = other?.startsWith('e') ? 'an' : 'a'

    this.report(
      from,
      path,
      other
        ? `\`${text}\` is ${article} ${other}, but this property accepts ${expected}`
        : `\`${text}\` not found: looked for ${expected} \`${reference.name}\` in module \`${reference.module}\``,
    )

    return undefined
  }

  private check(resource: Resource): void {
    const { manifest } = resource

    if (manifest.kind === 'model') {
      this.checkModel(resource, manifest)
    }

    if (manifest.kind === 'enum') {
      for (const key of ['name', 'value'] as const) {
        this.unique(
          resource,
          manifest.values.map((item, index) => [
            item[key],
            ['values', index, key],
          ]),
          `value ${key}`,
        )
      }
    }

    if (manifest.kind === 'error') {
      this.unique(
        resource,
        manifest.fields.map((field, index) => [
          field.name,
          ['fields', index, 'name'],
        ]),
        'field',
      )

      manifest.fields.forEach((field, index) => {
        this.checkType(resource, field, index)
      })
    }

    if (manifest.kind === 'dto') {
      DtoChecks.check(this, resource, manifest)
    }

    if (manifest.kind === 'repository') {
      OperationChecks.repository(this, resource, manifest)
    }

    if (manifest.kind === 'query') {
      OperationChecks.query(this, resource, manifest)
    }

    if (manifest.kind === 'custom_field_type') {
      for (const problem of Rules.check(manifest.type, manifest)) {
        this.report(resource, [], problem)
      }
    }
  }

  unique(
    resource: Resource,
    items: [string, PropertyKey[]][],
    what: string,
  ): void {
    const seen = new Set<string>()

    for (const [name, path] of items) {
      if (seen.has(name)) {
        this.report(resource, path, `${what} \`${name}\` is used twice`)
      }

      seen.add(name)
    }
  }

  /** What a model declares itself. */
  private checkModel(resource: Resource, model: Model): void {
    // Compared as columns: `userID` and `userId` would be the same one.
    this.unique(
      resource,
      [
        ...model.fields.map((field, index): [string, PropertyKey[]] => [
          DatabaseNames.column(field.name),
          ['fields', index, 'name'],
        ]),
        ...Relations.toOne(model).map((item): [string, PropertyKey[]] => [
          DatabaseNames.column(`${item.name}Id`),
          ['relationships', item.index, 'name'],
        ]),
      ],
      'column',
    )

    this.unique(
      resource,
      model.relationships.map((item, index) => [
        item.name,
        ['relationships', index, 'name'],
      ]),
      'relationship',
    )

    model.fields.forEach((field, index) => {
      this.checkField(resource, field, index)
    })

    for (const item of Relations.toOne(model)) {
      const path = ['relationships', item.index, 'model']
      this.resolve(resource, path, item.model, ['model'])
    }

    for (const item of Relations.toMany(model)) {
      this.checkToMany(resource, item.index, item.model)
    }
  }

  /**
   * Gives each model and DTO with `extends` the members of its base, then
   * checks what only the whole one can tell.
   */
  private inherit(): void {
    const declared = new Map(this.byId)
    const done = new Set<string>()

    const whole = (id: string, trail: string[]): Resource => {
      const resource = this.byId.get(id) as Resource
      const own = declared.get(id)?.manifest

      if (
        done.has(id) ||
        (own?.kind !== 'model' && own?.kind !== 'dto') ||
        !own.extends
      ) {
        return resource
      }

      const base = this.resolve(resource, ['extends'], own.extends, [own.kind])

      if (!base) {
        return resource
      }

      if (base.id === id || trail.includes(base.id)) {
        this.report(resource, ['extends'], 'extends makes a cycle')

        return resource
      }

      const parent = whole(base.id, [...trail, id])
      const merged =
        own.kind === 'model'
          ? this.merge(resource, own, parent)
          : DtoChecks.merge(this, resource, own, parent)

      this.byId.set(id, merged)
      done.add(id)

      return merged
    }

    for (const id of declared.keys()) {
      whole(id, [])
    }

    for (const resource of this.byId.values()) {
      if (resource.manifest.kind === 'model') {
        this.checkWhole(resource, resource.manifest, declared.get(resource.id))
      }

      if (resource.manifest.kind === 'dto') {
        DtoChecks.whole(this, resource, resource.manifest)
      }
    }
  }

  /** The members of the base come first, with references that still hold. */
  private merge(resource: Resource, own: Model, base: Resource): Resource {
    const parent = base.manifest as Model
    const full = (text: string, accepted: Kind[]) =>
      this.lookup(base, text, accepted)?.id ?? text

    const fields = parent.fields.map((field) => ({
      ...field,
      type: Graph.isNative(field.type)
        ? field.type
        : full(field.type, ['custom_field_type', 'enum']),
    }))

    const unique = parent.unique.map((entry) => ({
      ...entry,
      ...(entry.error && { error: full(entry.error, ['error']) }),
    }))

    const relationships = parent.relationships.map((item) => ({
      ...item,
      model: Array.isArray(item.model)
        ? ([full(item.model[0], ['model'])] as [string])
        : full(item.model, ['model']),
    }))

    const inherited = new Set([
      ...fields.map((field) => DatabaseNames.column(field.name)),
      ...Relations.toOne(parent).map((item) =>
        DatabaseNames.column(`${item.name}Id`),
      ),
      ...relationships.map((item) => item.name),
    ])

    const redeclared = (name: string, path: PropertyKey[]) => {
      const taken = inherited.has(name)

      if (taken) {
        this.report(resource, path, `\`${name}\` is already in ${base.name}`)
      }

      return !taken
    }

    return {
      ...resource,
      base: base.id,
      manifest: {
        ...own,
        fields: [
          ...fields,
          ...own.fields.filter((field, index) =>
            redeclared(DatabaseNames.column(field.name), [
              'fields',
              index,
              'name',
            ]),
          ),
        ],
        relationships: [
          ...relationships,
          ...own.relationships.filter((item, index) =>
            redeclared(item.name, ['relationships', index, 'name']),
          ),
        ],
        unique: [...unique, ...own.unique],
      },
    }
  }

  private checkWhole(
    resource: Resource,
    model: Model,
    declared: Resource | undefined,
  ): void {
    const keys = model.fields.filter((field) => field.primary_key).length

    if (keys !== 1) {
      this.report(
        resource,
        ['fields'],
        `a model needs exactly one field with \`primary_key: true\`, and has ${keys}`,
      )
    }

    const own = declared?.manifest as Model | undefined
    this.checkUnique(resource, model, own?.unique ?? [])
    this.checkUniqueErrors(resource, model)
  }

  /**
   * A repository creates the error of a `unique` from the entity it saves:
   * each field of the error comes from the property of the same name.
   */
  private checkUniqueErrors(resource: Resource, model: Model): void {
    model.unique.forEach((entry, position) => {
      const error = entry.error
        ? this.lookup(resource, entry.error, ['error'])
        : undefined

      if (error?.manifest.kind !== 'error') {
        return
      }

      for (const field of error.manifest.fields) {
        const problem = this.fill(resource, model, error, field)

        if (problem) {
          this.report(
            resource,
            ['unique', position],
            `unique: ${error.name} cannot be filled, ${problem}`,
          )
        }
      }
    })
  }

  private fill(
    resource: Resource,
    model: Model,
    error: Resource,
    wanted: { name: string; type: string; required: boolean },
  ): string | undefined {
    const field = model.fields.find((item) => item.name === wanted.name)
    const relation = Relations.toOne(model).find(
      (item) => `${item.name}Id` === wanted.name,
    )

    if (!field && !relation) {
      return wanted.required
        ? `${resource.name} has no \`${wanted.name}\``
        : undefined
    }

    const target = relation
      ? this.lookup(resource, relation.model, ['model'])
      : undefined

    const key =
      target &&
      (target.manifest as Model).fields.find((item) => item.primary_key)

    const source = field ?? key
    const from = field ? resource : target
    const actual = from && source && this.typeName(from, source.type)

    // What is missing was reported already.
    if (!actual) {
      return undefined
    }

    if (actual !== this.typeName(error, wanted.type)) {
      return `\`${wanted.name}\` has another type in ${resource.name}`
    }

    const optional = field
      ? !field.required || field.primary_key
      : !relation?.required

    return wanted.required && optional
      ? `\`${wanted.name}\` may be missing in ${resource.name}`
      : undefined
  }

  /** The native type, or the enum, a `type` stands for. */
  private typeName(from: Resource, type: string): string | undefined {
    if (Graph.isNative(type)) {
      return type
    }

    const found = this.lookup(from, type, ['custom_field_type', 'enum'])

    return found?.manifest.kind === 'custom_field_type'
      ? found.manifest.type
      : found?.id
  }

  private checkToMany(resource: Resource, index: number, text: string): void {
    const path = ['relationships', index, 'model']
    const target = this.resolve(resource, path, text, ['model'])

    if (
      target &&
      DatabaseNames.column(target.name) === DatabaseNames.column(resource.name)
    ) {
      this.report(
        resource,
        path,
        'many to many between models of the same name is not supported: ' +
          'declare a model for the join',
      )
    }
  }

  /** `own` is what the manifest itself writes; the model has the rest too. */
  private checkUnique(
    resource: Resource,
    model: Model,
    own: Model['unique'],
  ): void {
    const names = new Set([
      ...model.fields.map((field) => field.name),
      ...Relations.toOne(model).map((item) => item.name),
    ])

    const seen = new Set<string>()

    const inherited = model.unique.length - own.length

    model.unique.forEach((entry, position) => {
      const index = position - inherited
      const columns = [entry.fields].flat()
      const path = ['unique', index]

      // What the base declares was resolved in the base.
      if (index >= 0 && entry.error) {
        this.resolve(resource, [...path, 'error'], entry.error, ['error'])
      }

      for (const name of columns) {
        if (!names.has(name)) {
          this.report(
            resource,
            path,
            `unique: \`${name}\` is not a field or a relationship to one record`,
          )
        }
      }

      const key = [...columns].sort().join()

      if (seen.has(key) || new Set(columns).size !== columns.length) {
        this.report(resource, path, `unique: \`${key}\` is repeated`)
      }

      seen.add(key)
    })
  }

  private checkDefault(resource: Resource, field: Field): string[] {
    const value = field.default

    if (value === undefined) {
      return []
    }

    if (field.primary_key) {
      return ['a primary key takes no default']
    }

    const type = this.fieldType(resource, field.type)

    if (type.form === 'enum') {
      const manifest = type.resource.manifest
      const values = manifest.kind === 'enum' ? manifest.values : []

      return values.some((item) => item.name === value)
        ? []
        : [`the default must be the name of a value of ${type.resource.name}`]
    }

    const custom =
      type.form === 'custom' &&
      type.resource.manifest.kind === 'custom_field_type'
        ? [type.resource.manifest]
        : []

    return DefaultValue.check(type.type, value, [...custom, field])
  }

  /**
   * In a schema, tables and enum types share their names; two modules must not
   * share a schema.
   */
  private checkDatabaseNames(): void {
    const owners = new Map<string, string>()
    const modules = new Map<string, string>()

    const claim = (resource: Resource, path: PropertyKey[], name: string) => {
      const key = `${DatabaseNames.schema(resource.module)}.${name}`
      const other = owners.get(key)

      if (other) {
        this.report(resource, path, `\`${key}\` is already used by ${other}`)
      }

      owners.set(key, resource.id)
    }

    for (const resource of this.byId.values()) {
      const { manifest } = resource

      // Only these two are in the database.
      if (manifest.kind !== 'model' && manifest.kind !== 'enum') {
        continue
      }

      const schema = DatabaseNames.schema(resource.module)
      const module = modules.get(schema) ?? resource.module

      if (module !== resource.module) {
        this.report(
          resource,
          ['module'],
          `modules ${module} and ${resource.module} give the same schema \`${schema}\``,
        )
      }

      modules.set(schema, module)

      if (manifest.kind === 'enum') {
        claim(resource, ['name'], DatabaseNames.enum(resource.name))
        continue
      }

      claim(resource, ['name'], DatabaseNames.table(manifest))

      for (const item of Relations.toMany(manifest)) {
        const table = DatabaseNames.joinTable(manifest, item.name)
        claim(resource, ['relationships', item.index, 'name'], table)
      }
    }
  }

  /**
   * What a field of a model and one of an error share. Gives the native type,
   * which an enum does not have, or `false` when the type is unknown.
   */
  checkType(
    resource: Resource,
    field: ValueRules & { name: string; type: string },
    index: number,
  ): { type: NativeType | undefined } | false {
    const path = ['fields', index]
    const label = `field ${field.name}`
    let type: NativeType | undefined

    if (Graph.isNative(field.type)) {
      type = field.type
    } else {
      const found = this.resolve(resource, [...path, 'type'], field.type, [
        'custom_field_type',
        'enum',
      ])

      if (!found) {
        return false
      }

      type =
        found.manifest.kind === 'custom_field_type'
          ? found.manifest.type
          : undefined
    }

    for (const problem of Rules.check(type, field)) {
      this.report(resource, path, `${label}: ${problem}`)
    }

    return { type }
  }

  private checkField(resource: Resource, field: Field, index: number) {
    const checked = this.checkType(resource, field, index)

    if (!checked) {
      return
    }

    const { type } = checked
    const path = ['fields', index]
    const label = `field ${field.name}`

    for (const problem of this.checkDefault(resource, field)) {
      this.report(resource, [...path, 'default'], `${label}: ${problem}`)
    }

    if (!field.primary_key) {
      return
    }

    if (!field.required) {
      this.report(resource, path, `${label}: a primary key is always required`)
    }

    if (!(KEY_TYPES as readonly string[]).includes(type ?? '')) {
      this.report(
        resource,
        path,
        `${label}: a primary key must be ${KEY_TYPES.join(', ')}`,
      )
    }
  }
}
