import type { DtoBase } from '../manifests/dto-inheritance'
import type { Graph } from '../manifests/graph'
import type { ManifestOf } from '../manifests/types'
import { Naming } from '../naming'
import { type FieldInfo, FieldMapper } from './fields'
import { ImportSet } from './imports'
import { Layout } from './layout'
import type { FileSpec, RenderInput } from './types'

export class SimpleKinds {
  static enum({ resource }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'enum') {
      return []
    }

    return [
      {
        path: Layout.enum(manifest.module, manifest.name),
        template: 'enum/enum.ts.hbs',
        context: {
          name: manifest.name,
          description: manifest.description,
          values: manifest.values,
        },
      },
    ]
  }

  static error({ resource }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'error') {
      return []
    }

    const context = {
      name: manifest.name,
      description: manifest.description,
      message: Naming.sentence(manifest.name),
      spec: Layout.spec(Layout.error(manifest.module, manifest.name)),
    }

    return [
      {
        path: Layout.error(manifest.module, manifest.name),
        template: 'error/error.ts.hbs',
        context,
      },
      {
        path: Layout.errorTest(manifest.module, manifest.name),
        template: 'error/error.test.ts.hbs',
        context,
      },
    ]
  }

  /** `.describe('...')`: the description of a field, kept in the schema. */
  private static describe(description: string): string {
    const text = description.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

    return `.describe('${text}')`
  }

  static dto({ resource, graph }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'dto') {
      return []
    }

    const mapper = new FieldMapper(graph)
    const fromQuery = graph.isQueryDto(manifest.name)
    const own = manifest.fields.map((field) =>
      mapper.describe(field, fromQuery),
    )

    const schema = SimpleKinds.schema(manifest, own, graph)

    return [
      {
        path: Layout.dto(manifest.module, manifest.name),
        template: 'dto/dto.ts.hbs',
        context: {
          name: manifest.name,
          description: manifest.description,
          schemaName: Layout.schemaName(manifest.name),
          schemaSpec: Layout.spec(
            Layout.dtoSchema(manifest.module, manifest.name),
          ),
        },
      },
      {
        path: Layout.dtoSchema(manifest.module, manifest.name),
        template: 'dto/schema.ts.hbs',
        context: {
          schemaName: Layout.schemaName(manifest.name),
          expression: schema.expression,
          imports: schema.imports.render(),
        },
      },
    ]
  }

  /**
   * The schema of a DTO, which is also its type: the DTO is `z.infer` of it.
   * One that extends others is written as `.omit` and `.extend` of their
   * schemas, so a rule changed in a base reaches its children.
   */
  private static schema(
    manifest: ManifestOf<'dto'>,
    own: FieldInfo[],
    graph: Graph,
  ): { expression: string; imports: ImportSet } {
    const imports = new ImportSet()

    for (const field of own) {
      if (field.enumRef) {
        imports.value(field.enumRef.spec, field.enumRef.name)
      }
    }

    const shape = (fields: FieldInfo[]) =>
      `{\n${fields.map((field) => `  ${field.name}: ${field.zod}${SimpleKinds.describe(field.description)},`).join('\n\n')}\n}`

    const object = `z.strictObject(${shape(own)})`
    const bases = graph.dtos.bases(manifest)

    if (bases.length === 0) {
      return { expression: object, imports: imports.value('zod', 'z') }
    }

    const omitted = (base: DtoBase) => {
      imports.value(
        Layout.spec(Layout.dtoSchema(base.dto.module, base.dto.name)),
        Layout.schemaName(base.dto.name),
      )

      const names = base.omit.map((name) => `${name}: true`).join(', ')

      return names ? `.omit({ ${names} })` : ''
    }

    const [first, ...rest] = bases as [DtoBase, ...DtoBase[]]
    const root = Layout.schemaName(first.dto.name)
    const calls = [
      omitted(first),
      ...rest.map(
        (base) =>
          `.extend(${Layout.schemaName(base.dto.name)}${omitted(base)}.shape)`,
      ),
      ...(own.length > 0 ? [`.extend(${shape(own)})`] : []),
    ].filter(Boolean)

    // Biome keeps a chain of up to two calls on one line.
    const expression =
      calls.length <= 2
        ? `${root}${calls.join('')}`
        : [root, ...calls].join('\n  ')

    // `z` is only used by the fields the DTO adds itself.
    return {
      expression,
      imports: own.length > 0 ? imports.value('zod', 'z') : imports,
    }
  }
}
