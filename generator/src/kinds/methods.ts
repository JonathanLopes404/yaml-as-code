import type { Graph } from '../manifests/graph'
import type { ManifestOf } from '../manifests/types'
import { FieldMapper } from './fields'
import type { ImportSet } from './imports'
import { Layout } from './layout'

type Method = ManifestOf<'port'>['methods'][number]

const WIDTH = 80

export interface MethodView {
  name: string
  description: string
  /** The method in an interface: no body. */
  declaration: string
  /** The method of a class: ends in ` {`. */
  definition: string
}

interface Result {
  success: string
  error: string
}

/** Signature of a port or repository method, and the imports it needs. */
export class MethodViews {
  static build(
    methods: Method[],
    graph: Graph,
    imports: ImportSet,
  ): MethodView[] {
    return methods.map((method) => MethodViews.one(method, graph, imports))
  }

  private static one(
    method: Method,
    graph: Graph,
    imports: ImportSet,
  ): MethodView {
    if (method.output === 'callback_result') {
      return MethodViews.callback(method, graph, imports)
    }

    const params = MethodViews.params(method, graph, imports)
    const result = MethodViews.result(method.output, graph, imports)

    return {
      name: method.name,
      description: method.description,
      declaration: MethodViews.signature(method.name, params, result, ''),
      definition: MethodViews.signature(method.name, params, result, ' {'),
    }
  }

  /** `execute<T, E>(callback: () => ResultAsync<T, E>): ResultAsync<T, E | Error>`. */
  private static callback(
    method: Method,
    graph: Graph,
    imports: ImportSet,
  ): MethodView {
    const errors = 'errors' in method ? method.errors : []

    for (const name of errors) {
      const error = graph.require('error', name)
      imports.type(Layout.spec(Layout.error(error.module, name)), name)
    }

    const params = 'callback: () => ResultAsync<T, E>'
    const result = {
      success: 'T',
      error: ['E', ...errors, 'Error'].join(' | '),
    }

    const name = `${method.name}<T, E>`

    return {
      name: method.name,
      description: method.description,
      declaration: MethodViews.signature(name, params, result, ''),
      definition: MethodViews.signature(name, params, result, ' {'),
    }
  }

  /** `input: CreateUserDTO`, `input: string` or nothing. */
  private static params(
    method: Method,
    graph: Graph,
    imports: ImportSet,
  ): string {
    const { input } = method

    if (input === undefined) {
      return ''
    }

    if (typeof input === 'object') {
      return `input: ${new FieldMapper(graph).tsType(input.type)}`
    }

    const dto = graph.require('dto', input)
    imports.type(Layout.spec(Layout.dto(dto.module, dto.name)), dto.name)

    return `input: ${input}`
  }

  /** The success type, and the errors the method may fail with. */
  private static result(
    output: Exclude<Method['output'], 'callback_result'>,
    graph: Graph,
    imports: ImportSet,
  ): Result {
    if (output === 'void') {
      return { success: 'void', error: 'Error' }
    }

    const model = graph.find('model', output.success)

    if (model) {
      const file = Layout.entity(model.module, model.name)
      imports.type(Layout.spec(file), model.name)
    }

    for (const name of output.errors) {
      const error = graph.require('error', name)
      imports.type(Layout.spec(Layout.error(error.module, name)), name)
    }

    const success = new FieldMapper(graph).tsType(output.success)

    return {
      success: output.nullable ? `${success} | null` : success,
      error: [...output.errors, 'Error'].join(' | '),
    }
  }

  /** One line when it fits in 80 columns, else the way Biome breaks it. */
  static signature(
    name: string,
    params: string,
    result: Result,
    end: string,
  ): string {
    const type = `ResultAsync<${result.success}, ${result.error}>`
    const single = `  ${name}(${params}): ${type}${end}`

    if (single.length <= WIDTH) {
      return single
    }

    const head = params ? `  ${name}(\n    ${params},\n  ): ` : `  ${name}(): `
    const tail = `${head.split('\n').at(-1)}${type}${end}`

    if (tail.length <= WIDTH) {
      return `${head}${type}${end}`
    }

    const broken = `ResultAsync<\n    ${result.success},\n    ${result.error}\n  >`

    return `${head}${broken}${end}`
  }
}
