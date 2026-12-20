import type { Graph } from './graph'
import { ManifestError } from './load'
import type { Manifest } from './types'

type Kind = Manifest['kind']

/** `kind.module.Name`: how a manifest names another resource. */
const qualified = (manifest: Manifest) =>
  `${manifest.kind}.${manifest.module}.${manifest.name}`

/** Who uses what: the direct references between resources. */
export class References {
  constructor(private readonly graph: Graph) {}

  /** The resources that use `target` (`kind.module.Name`), sorted. */
  to(target: string): string[] {
    const known = this.graph.resources.map((item) => qualified(item.manifest))

    if (!known.includes(target)) {
      throw new ManifestError(
        `${target} not found: write it as <kind>.<module>.<Name>, e.g. dto.core.PaginationDTO`,
      )
    }

    const users = this.graph.resources
      .map((item) => item.manifest)
      .filter((manifest) => this.of(manifest).includes(target))
      .map(qualified)

    return [...new Set(users)].sort((first, second) =>
      first.localeCompare(second),
    )
  }

  /** What one manifest uses directly, as `kind.module.Name`. */
  of(manifest: Manifest): string[] {
    const found = this.uses(manifest).filter(
      (name): name is string => name !== undefined,
    )

    return [...new Set(found)]
  }

  private uses(manifest: Manifest): (string | undefined)[] {
    switch (manifest.kind) {
      case 'model':
        return [
          ...manifest.fields.map((field) => this.type(field.type)),
          ...manifest.relationships.flatMap((item) =>
            [item.model].flat().map((name) => this.named('model', name)),
          ),
        ]
      case 'dto':
        return [
          ...[manifest.extends ?? []]
            .flat()
            .map((name) => this.named('dto', name)),
          ...manifest.fields.flatMap((field) => [
            this.type(field.type),
            field.items && this.type(field.items.type),
          ]),
        ]
      case 'repository':
        return [
          this.named('model', manifest.model),
          ...this.methods(manifest.methods),
        ]
      case 'port':
        return this.methods(manifest.methods)
      case 'use_case':
        return [
          this.named('dto', manifest.input),
          this.shape(manifest.output.success),
          ...manifest.output.errors.map((name) => this.named('error', name)),
          ...manifest.dependencies.map(
            (name) =>
              this.named('repository', name) ?? this.named('port', name),
          ),
        ]
      case 'query':
        return [
          typeof manifest.input === 'string'
            ? this.named('dto', manifest.input)
            : undefined,
          this.shape(manifest.output.success),
          ...manifest.output.errors.map((name) => this.named('error', name)),
        ]
      case 'controller':
        return manifest.methods.flatMap((method) => [
          this.named('dto', method.schema.body ?? ''),
          this.named('dto', method.schema.query ?? ''),
          this.named('use_case', method.handler) ??
            this.named('query', method.handler),
          ...Object.values(method.responses).flatMap((response) =>
            response.errors.map((name) => this.named('error', name)),
          ),
        ])
      default:
        return []
    }
  }

  private methods(
    methods: Extract<Manifest, { kind: 'port' }>['methods'],
  ): (string | undefined)[] {
    return methods.flatMap((method) => {
      const input =
        typeof method.input === 'string'
          ? this.named('dto', method.input)
          : undefined

      if (method.output === 'callback_result') {
        return [
          input,
          ...method.errors.map((name) => this.named('error', name)),
        ]
      }

      if (method.output === 'void') {
        return [input]
      }

      return [
        input,
        this.shape(method.output.success),
        ...method.output.errors.map((name) => this.named('error', name)),
      ]
    })
  }

  /** A field type: an enum or a custom field type; a built-in is no resource. */
  private type(type: string): string | undefined {
    const item = this.graph.enumByType(type)

    return item ? qualified(item) : this.named('custom_field_type', type)
  }

  /** An output: a DTO or a model; `id`, `void` and the built-ins are neither. */
  private shape(name: string): string | undefined {
    return this.named('dto', name) ?? this.named('model', name)
  }

  private named(kind: Kind, name: string): string | undefined {
    const found = this.graph.resources
      .map((item) => item.manifest)
      .find((manifest) => manifest.kind === kind && manifest.name === name)

    return found && qualified(found)
  }
}
