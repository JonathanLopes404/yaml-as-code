import type { Graph } from '../manifests/graph'
import { RESPONSE_HELPERS } from '../manifests/responses'
import type { ManifestOf } from '../manifests/types'
import { Naming } from '../naming'
import { FieldMapper } from './fields'
import { ImportSet } from './imports'
import { Layout } from './layout'
import { QueryKind } from './query'
import type { FileSpec, RenderInput } from './types'
import { SUCCESS_SAMPLES, UseCaseKind } from './use-case'

type Controller = ManifestOf<'controller'>
type Method = Controller['methods'][number]
type Pair = [from: string, name: string]

const WIDTH = 80

/** What a method calls: a use case or a query. `custom` has none. */
interface HandlerView {
  /** The class or interface the controller holds. */
  type: string
  /** The DI token, when it is not the class itself. */
  token?: string
  /** Where the type, and the token if any, come from. */
  from: string
  /** The type of what it answers with, for the presenter. */
  successType: string
  sample: string
  /** A page of a list: answered with `okWithPagination`. */
  paginated: boolean
  /** What the success type and the sample need imported. */
  successImports: Pair[]
  input: ManifestOf<'use_case'>['input'] | ManifestOf<'query'>['input']
}

export class ControllerKind {
  static render({ resource, graph }: RenderInput): FileSpec[] {
    const manifest = resource.manifest

    if (manifest.kind !== 'controller') {
      return []
    }

    const methods = manifest.methods.map((method) =>
      ControllerKind.method(method, graph),
    )

    return [
      ControllerKind.controller(manifest, methods),
      ControllerKind.presenter(manifest, methods),
      ControllerKind.routes(manifest, methods),
      ControllerKind.presenterTest(manifest, methods),
    ]
  }

  static method(method: Method, graph: Graph) {
    const statuses = Object.entries(method.responses)
    const [successStatus] =
      statuses.find(([status]) => status.startsWith('2')) ?? []

    const handler = ControllerKind.handler(method, graph)

    return {
      name: method.name,
      description: method.description,
      verb: method.method.toLowerCase(),
      route: method.route,
      custom: handler === undefined,
      handler,
      handlerProp: Naming.camel(method.handler),
      success: {
        status: Number(successStatus),
        helper: handler?.paginated
          ? 'okWithPagination'
          : (RESPONSE_HELPERS[successStatus as string] as string),
        type: handler?.successType ?? 'unknown',
        sample: handler?.sample ?? 'undefined',
        body: handler?.paginated
          ? `{ ok: true, data: ${QueryKind.PAGE.data}, pagination: ${QueryKind.PAGE.pagination} }`
          : `{ ok: true, data: ${handler?.sample ?? 'undefined'} }`,
      },
      errors: statuses.flatMap(([status, item]) =>
        item.errors.map((name) => ({
          name,
          module: graph.require('error', name).module,
          status: Number(status),
          handler: ControllerKind.errorHandler(
            name,
            RESPONSE_HELPERS[status] as string,
          ),
        })),
      ),
      ...ControllerKind.request(method, graph),
    }
  }

  private static handler(
    method: Method,
    graph: Graph,
  ): HandlerView | undefined {
    const found = graph.handlerOf(method.handler)

    if (!found) {
      return undefined
    }

    if (found.kind === 'use_case') {
      const useCase = found.manifest

      return {
        type: useCase.name,
        from: Layout.spec(Layout.useCase(useCase.module, useCase.name)),
        successType: UseCaseKind.successType(useCase.output.success),
        sample: SUCCESS_SAMPLES[useCase.output.success] ?? 'undefined',
        paginated: false,
        successImports: [],
        input: useCase.input,
      }
    }

    const query = found.manifest

    return {
      type: query.name,
      token: `${query.name}Token`,
      from: Layout.spec(Layout.query(query.module, query.name)),
      successType: QueryKind.successType(query),
      sample: QueryKind.sample(query),
      paginated: query.output.paginated,
      successImports: QueryKind.outputImports(query, graph),
      input: query.input,
    }
  }

  /** What the request carries: the generic, the route schema and the call. */
  private static request(method: Method, graph: Graph) {
    const { body, query, params = {} } = method.schema
    const names = Object.keys(params)
    const mapper = new FieldMapper(graph)
    const type = (name: string) => mapper.tsType(params[name] as string)

    const generic = [
      names.length > 0
        ? `Params: { ${names.map((name) => `${name}: ${type(name)}`).join('; ')} }`
        : undefined,
      query ? `Querystring: ${query}` : undefined,
      body ? `Body: ${body}` : undefined,
    ].filter(Boolean)

    const entries = [
      names.length > 0
        ? `params: z.object({ ${names.map((name) => `${name}: ${mapper.paramZod(params[name] as string)}`).join(', ')} })`
        : undefined,
      query ? `querystring: ${Layout.schemaName(query)}` : undefined,
      body ? `body: ${Layout.schemaName(body)}` : undefined,
    ].filter(Boolean)

    const sources = [
      names.length > 0 ? 'request.params' : undefined,
      query ? 'request.query' : undefined,
      body ? 'request.body' : undefined,
    ].filter(Boolean) as string[]

    const dtos = [query, body].filter(Boolean) as string[]

    return {
      generic: generic.length > 0 ? `<{ ${generic.join('; ')} }>` : '',
      schemaEntries: entries.join(', '),
      usesParams: names.length > 0,
      dtos: dtos.map((name) => {
        const dto = graph.require('dto', name)

        return {
          name,
          type: [Layout.spec(Layout.dto(dto.module, name)), name] as Pair,
          schema: [
            Layout.spec(Layout.dtoSchema(dto.module, name)),
            Layout.schemaName(name),
          ] as Pair,
        }
      }),
      args: ControllerKind.args(method, graph, names, sources),
    }
  }

  /** The argument of `execute`: the one param, or the merged request. */
  private static args(
    method: Method,
    graph: Graph,
    names: string[],
    sources: string[],
  ): string {
    const handler = ControllerKind.handler(method, graph)

    if (handler?.input === undefined) {
      return ''
    }

    if (typeof handler.input === 'object' && names.length === 1) {
      return `request.params.${names[0]}`
    }

    if (sources.length === 1) {
      return sources[0] as string
    }

    return `{ ${sources.map((source) => `...${source}`).join(', ')} }`
  }

  /** `Name: (error: Name) => HttpResponses.conflict(error.message),`, wrapped at 80. */
  private static errorHandler(name: string, helper: string): string {
    const head = `          ${name}: (error: ${name}) =>`
    const call = `this.http.${helper}(error.message),`
    const single = `${head} ${call}`

    return single.length <= WIDTH ? single : `${head}\n            ${call}`
  }

  static names(manifest: Controller) {
    const base = Naming.strip(manifest.name, 'Controller')

    return {
      presenter: `${base}Presenter`,
      routes: `${Naming.camel(base)}Routes`,
    }
  }

  private static controller(manifest: Controller, methods: Methods): FileSpec {
    const { presenter } = ControllerKind.names(manifest)
    const imports = new ImportSet()
      .value('tsyringe', 'inject', 'injectable')
      .type('fastify', 'FastifyReply', 'FastifyRequest')
      .type('@/infra/fastify/types', 'PresenterFactory')
      .type(
        Layout.spec(Layout.presenter(manifest.module, manifest.name)),
        presenter,
      )

    const handlers = new Map<string, NonNullable<Methods[number]['handler']>>()

    for (const method of methods) {
      if (method.handler) {
        handlers.set(method.handler.type, method.handler)
      }

      for (const dto of method.dtos) {
        imports.type(...dto.type)
      }
    }

    const injected = [...handlers.values()].map((handler) => {
      imports.value(handler.from, handler.token ?? handler.type)

      if (handler.token) {
        imports.type(handler.from, handler.type)
      }

      return {
        token: handler.token ?? handler.type,
        type: handler.type,
        prop: Naming.camel(handler.type),
      }
    })

    return {
      path: Layout.controller(manifest.module, manifest.name),
      template: 'controller/controller.ts.hbs',
      context: {
        name: manifest.name,
        description: manifest.description,
        presenter,
        handlers: injected,
        methods,
        imports: imports.render(),
      },
    }
  }

  private static presenter(manifest: Controller, methods: Methods): FileSpec {
    const { presenter } = ControllerKind.names(manifest)
    const presented = methods.filter((method) => !method.custom)
    const imports = new ImportSet()
      .type('fastify', 'FastifyReply', 'FastifyRequest')
      .type('neverthrow', 'Result')
      .value('@/infra/fastify/helpers/response', 'HttpResponseHelper')

    for (const method of presented) {
      for (const [from, name] of method.handler?.successImports ?? []) {
        imports.type(from, name)
      }

      for (const error of method.errors) {
        imports.type(
          Layout.spec(Layout.error(error.module, error.name)),
          error.name,
        )
      }
    }

    return {
      path: Layout.presenter(manifest.module, manifest.name),
      template: 'controller/presenter.ts.hbs',
      context: {
        controller: manifest.name,
        presenter,
        methods: presented,
        imports: imports.render(),
      },
    }
  }

  private static routes(manifest: Controller, methods: Methods): FileSpec {
    const { routes } = ControllerKind.names(manifest)
    const imports = new ImportSet()
      .type('fastify-type-provider-zod', 'FastifyPluginAsyncZod')
      .value('tsyringe', 'container')
      .value(
        Layout.spec(Layout.controller(manifest.module, manifest.name)),
        manifest.name,
      )

    if (methods.some((method) => method.usesParams)) {
      imports.value('zod', 'z')
    }

    for (const method of methods) {
      for (const dto of method.dtos) {
        imports.value(...dto.schema)
      }
    }

    return {
      path: Layout.routes(manifest.api_version, manifest.module, manifest.name),
      template: 'controller/routes.ts.hbs',
      context: {
        routes,
        controller: manifest.name,
        calls: methods.map((method) => ControllerKind.routeCall(method)),
        imports: imports.render(),
      },
    }
  }

  private static presenterTest(
    manifest: Controller,
    methods: Methods,
  ): FileSpec {
    const { presenter } = ControllerKind.names(manifest)
    const presented = methods.filter((method) => !method.custom)
    const imports = new ImportSet()
      .value('neverthrow', 'err', 'ok')
      .value('vitest', 'describe', 'expect', 'it')
      .value('@tests/helpers/make-http', 'makeHttp')
      .value(
        Layout.spec(Layout.presenter(manifest.module, manifest.name)),
        presenter,
      )

    for (const method of presented) {
      // Only what the sample names: a page is a plain object.
      for (const [from, name] of method.handler?.successImports ?? []) {
        if (method.success.sample.includes(name)) {
          imports.type(from, name)
        }
      }

      for (const error of method.errors) {
        imports.value(
          Layout.spec(Layout.error(error.module, error.name)),
          error.name,
        )
      }
    }

    return {
      path: Layout.presenterTest(manifest.module, manifest.name),
      template: 'controller/presenter.test.ts.hbs',
      context: { presenter, methods: presented, imports: imports.render() },
    }
  }

  /** `app.get(route, { schema: { ... } }, controller.x.bind(controller))`. */
  private static routeCall(method: Methods[number]): string {
    const options = method.schemaEntries
      ? `{ schema: { ${method.schemaEntries} } }`
      : undefined

    const handler = `controller.${method.name}.bind(controller)`
    const args = [`'${method.route}'`, options, handler].filter(Boolean)
    const single = `  app.${method.verb}(${args.join(', ')})`

    if (single.length <= WIDTH) {
      return single
    }

    return `  app.${method.verb}(\n${args.map((arg) => `    ${arg},`).join('\n')}\n  )`
  }
}

type Methods = ReturnType<typeof ControllerKind.method>[]
