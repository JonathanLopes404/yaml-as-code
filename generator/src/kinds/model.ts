import { FieldMapper } from './fields'
import { ImportSet } from './imports'
import { Layout } from './layout'
import type { FileSpec, RenderInput } from './types'

export class ModelKind {
  static render({ resource, graph }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'model' || !manifest.base) {
      return []
    }

    const mapper = new FieldMapper(graph)
    const fields = mapper.model(manifest)
    const types = new ImportSet()
    const entityImports = new ImportSet().type(
      './types',
      `${manifest.name}Props`,
      `New${manifest.name}Props`,
    )

    const test = new ImportSet()
      .value('vitest', 'describe', 'expect', 'it')
      .value(
        Layout.spec(Layout.entity(manifest.module, manifest.name)),
        manifest.name,
      )

    for (const field of fields) {
      if (!field.enumRef) {
        continue
      }

      types.type(field.enumRef.spec, field.enumRef.name)
      entityImports.type(field.enumRef.spec, field.enumRef.name)
      test.value(field.enumRef.spec, field.enumRef.name)
    }

    const context = {
      name: manifest.name,
      description: manifest.description,
      fields: fields.map((field) => ({
        ...field,
        testValue: field.nullable ? 'null' : field.sample,
      })),
    }

    return [
      {
        path: Layout.entityTypes(manifest.module, manifest.name),
        template: 'model/entity-types.ts.hbs',
        context: { ...context, imports: types.render() },
      },
      {
        path: Layout.entity(manifest.module, manifest.name),
        template: 'model/entity.ts.hbs',
        context: { ...context, imports: entityImports.render() },
      },
      {
        path: Layout.entityTest(manifest.module, manifest.name),
        template: 'model/entity.test.ts.hbs',
        context: { ...context, imports: test.render() },
      },
    ]
  }
}
