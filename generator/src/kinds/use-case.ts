import { Naming } from '../naming'
import { ImportSet } from './imports'
import { Layout } from './layout'
import type { FileSpec, RenderInput } from './types'

const SUCCESS_TYPES: Record<string, string> = {
  id: 'number',
  void: 'void',
  string: 'string',
  boolean: 'boolean',
}

export const SUCCESS_SAMPLES: Record<string, string> = {
  id: '1',
  void: 'undefined',
  string: "'sample'",
  boolean: 'true',
}

export class UseCaseKind {
  static successType(success: string): string {
    return SUCCESS_TYPES[success] ?? success
  }

  /** The `execute` line: one line when it fits in 80 columns. */
  private static signature(input: string, success: string, errors: string) {
    const result = `ResultAsync<${success}, ${errors}>`
    const single = `  execute(input: ${input}): ${result} {`

    if (single.length <= 80) {
      return single
    }

    return `  execute(\n    input: ${input},\n  ): ${result} {`
  }

  /** `const sut = new X(a, b)`, wrapped in 80 columns like Biome does. */
  private static construct(name: string, mocks: string[]): string {
    const single = `  const sut = new ${name}(${mocks.join(', ')})`

    if (single.length <= 80) {
      return single
    }

    return `  const sut = new ${name}(\n${mocks.map((mock) => `    ${mock},`).join('\n')}\n  )`
  }

  static render({ resource, graph }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'use_case') {
      return []
    }

    const imports = new ImportSet()
      .value('neverthrow', 'errAsync')
      .type('neverthrow', 'ResultAsync')
      .value('tsyringe', 'inject', 'injectable')
      .type(
        Layout.spec(Layout.dto(manifest.module, manifest.input)),
        manifest.input,
      )

    for (const error of manifest.output.errors) {
      const { module } = graph.require('error', error)
      imports.type(Layout.spec(Layout.error(module, error)), error)
    }

    const dependencies = manifest.dependencies.map((name) => {
      const declared =
        graph.find('repository', name) ?? graph.require('port', name)

      const file =
        declared.kind === 'repository'
          ? Layout.repositoryPort(declared.module, name)
          : Layout.port(declared.module, name)

      imports.value(Layout.spec(file), `${name}Token`)
      imports.type(Layout.spec(file), name)

      return { token: `${name}Token`, type: name, prop: Naming.camel(name) }
    })

    const testImports = new ImportSet()
      .value('vitest', 'describe', 'expect', 'it')
      .value(
        Layout.spec(Layout.useCase(manifest.module, manifest.name)),
        manifest.name,
      )

    if (dependencies.length > 0) {
      testImports.value('@tests/helpers/create-mock', 'createMock')
    }

    for (const name of manifest.dependencies) {
      const declared =
        graph.find('repository', name) ?? graph.require('port', name)

      const file =
        declared.kind === 'repository'
          ? Layout.repositoryPort(declared.module, name)
          : Layout.port(declared.module, name)

      testImports.type(Layout.spec(file), name)
    }

    const errors = [...manifest.output.errors, 'Error']
    const context = {
      name: manifest.name,
      description: manifest.description,
      input: manifest.input,
      successType: UseCaseKind.successType(manifest.output.success),
      dependencies,
      signature: UseCaseKind.signature(
        manifest.input,
        UseCaseKind.successType(manifest.output.success),
        errors.join(' | '),
      ),
    }

    return [
      {
        path: Layout.useCase(manifest.module, manifest.name),
        template: 'use-case/use-case.ts.hbs',
        context: { ...context, imports: imports.render() },
      },
      {
        path: Layout.useCaseTest(manifest.module, manifest.name),
        template: 'use-case/use-case.test.ts.hbs',
        context: {
          name: manifest.name,
          dependencies: dependencies.map((item) => ({
            ...item,
            mock: `${item.prop}Mock`,
          })),
          imports: testImports.render(),
          construct: UseCaseKind.construct(
            manifest.name,
            dependencies.map((item) => `${item.prop}Mock`),
          ),
        },
      },
    ]
  }
}
