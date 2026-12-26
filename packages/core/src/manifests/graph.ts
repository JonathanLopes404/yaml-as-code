import { CheckError } from '../errors.ts'
import { KEY_TYPES, NATIVE_TYPES } from '../spec/consts.ts'
import type { Field, Kind, Model, NativeType } from '../spec/types.ts'
import type { Diagnostic } from '../types.ts'
import { ManifestLoader } from './load.ts'
import { References } from './references.ts'
import { Rules } from './rules.ts'
import type { FieldType, Loaded, Resource } from './types.ts'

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

    for (const resource of graph.byId.values()) {
      graph.check(resource)
    }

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

  private static isNative(type: string): type is NativeType {
    return (NATIVE_TYPES as readonly string[]).includes(type)
  }

  private lookup(
    from: Resource,
    text: string,
    accepted: Kind[],
  ): Resource | undefined {
    const reference = References.parse(text, from.module)
    const kinds = reference.kind ? [reference.kind] : accepted

    // Names of different kinds never collide: they differ in case.
    return kinds
      .filter((kind) => accepted.includes(kind))
      .map((kind) =>
        this.byId.get(`${kind}.${reference.module}.${reference.name}`),
      )
      .find((found) => found !== undefined)
  }

  private report(resource: Resource, path: PropertyKey[], message: string) {
    this.diagnostics.push({
      file: resource.file,
      line: resource.lineOf(path),
      message,
    })
  }

  /** Resolves a reference and records it, or reports why it cannot. */
  private resolve(
    from: Resource,
    path: PropertyKey[],
    text: string,
    accepted: Kind[],
  ): Resource | undefined {
    const found = this.lookup(from, text, accepted)

    if (found) {
      const ids = this.uses.get(from.id) ?? new Set<string>()
      this.uses.set(from.id, ids.add(found.id))

      return found
    }

    const reference = References.parse(text, from.module)
    const target = `${reference.module}.${reference.name}`
    const allKinds: Kind[] = ['model', 'enum', 'custom_field_type']

    if (allKinds.some((kind) => this.broken.has(`${kind}.${target}`))) {
      return undefined
    }

    const other = allKinds.find((kind) => this.byId.has(`${kind}.${target}`))
    const expected = accepted.join(' or ')

    this.report(
      from,
      path,
      other
        ? `\`${text}\` is a ${other}, but this property accepts ${expected}`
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

    if (manifest.kind === 'custom_field_type') {
      for (const problem of Rules.check(manifest.type, manifest)) {
        this.report(resource, [], problem)
      }
    }
  }

  private unique(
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

  private checkModel(resource: Resource, model: Model): void {
    this.unique(
      resource,
      [
        ...model.fields.map((field, index): [string, PropertyKey[]] => [
          field.name,
          ['fields', index, 'name'],
        ]),
        ...model.relationships.map((item, index): [string, PropertyKey[]] => [
          `${item.name}Id`,
          ['relationships', index, 'name'],
        ]),
      ],
      'field',
    )

    model.fields.forEach((field, index) => {
      this.checkField(resource, field, index)
    })

    model.relationships.forEach((item, index) => {
      this.resolve(resource, ['relationships', index, 'model'], item.model, [
        'model',
      ])
    })

    const keys = model.fields.filter((field) => field.primary_key).length

    if (keys !== 1) {
      this.report(
        resource,
        ['fields'],
        `a model needs exactly one field with \`primary_key: true\`, and has ${keys}`,
      )
    }
  }

  private checkField(resource: Resource, field: Field, index: number) {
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
        return
      }

      type =
        found.manifest.kind === 'custom_field_type'
          ? found.manifest.type
          : undefined
    }

    for (const problem of Rules.check(type, field)) {
      this.report(resource, path, `${label}: ${problem}`)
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
