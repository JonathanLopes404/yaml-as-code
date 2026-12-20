# `controller`

HTTP endpoints. Each method names a [use case](use-case.md) or a [query](query.md) (or `custom`, written by hand) and says which status each outcome becomes. From one file you get the controller, the presenter (result to status), the routes with validation and a test.

## Example

[`manifests/users/controllers/users.yaml`](../../manifests/users/controllers/users.yaml)

```yaml
kind: controller
name: UsersController
module: users
description: HTTP endpoints to manage users.
api_version: v1
methods:
  - name: create
    description: Create a user.
    method: POST
    route: /
    schema:
      body: CreateUserDTO
    handler: CreateUserUseCase
    responses:
      201:
        description: The user was created; the answer carries its id.
      409:
        description: The e-mail is already in use.
        errors:
          - EmailAlreadyInUse
```

## Fields

| Field | Required | Meaning |
|---|---|---|
| `kind`, `name`, `module`, `description` | yes | `name` ends in `Controller`. |
| `api_version` | yes | `v1`: the routes sit in `routes/v1/` and under the prefix `/v1`. |
| `methods` | yes | At least one. |

Each method:

| Field | Required | Meaning |
|---|---|---|
| `name`, `description` | yes | |
| `method` | yes | `GET`, `POST`, `PUT`, `PATCH` or `DELETE`. |
| `route` | yes | Added to the prefix `/<api_version>/<module>`. `/` means the prefix itself: `POST /v1/users`. `:name` is a route param. |
| `schema.body` | no | The [dto](dto.md) the JSON body must match. |
| `schema.query` | no | The [dto](dto.md) the query string must match. Its numbers are coerced (they arrive as text), and a `boolean` field is refused. |
| `schema.params` | no | The route params, each name with a built-in or custom field type: `userId: id`. Every name must appear in the `route` as `:userId`. |
| `handler` | yes | A [use case](use-case.md), a [query](query.md), or `custom`. |
| `responses` | yes | A status code to a `description` and the `errors` that become it. Exactly one 2xx: the success (`200` or `201`). An error status is `400`, `404` or `409`. |

What the request carries is what the handler receives as `input`: the body, the query string or the params alone; a mix of them is merged into one object (`{ ...request.params, ...request.body }`). A handler whose input is a plain type (`input: { type: id }`) takes the one route param. `pnpm validate` refuses a request that does not fit: a handler with no `input` but a request that carries data, or a plain input with more than one param.

### `handler: custom`

Some endpoints do not fit "call a handler, map the result to a status": a redirect, a download, cookies. With `handler: custom` the generator writes the route (with its validation) and an empty controller method that you write, and it writes no presenter method nor presenter test. The example app has none; this is how one looks:

```yaml
  - name: ping
    description: Answer that the routes are up, without touching the database.
    method: GET
    route: /ping
    handler: custom
    responses:
      200:
        description: The routes are up.
```

```ts
async ping(_request: FastifyRequest, reply: FastifyReply) {
  return reply.send({ ok: true, data: 'pong' })
}
```

The `responses` still document the endpoint. Only the body of the method is yours: a later `pnpm sync` keeps it.

## What it generates

| File | What |
|---|---|
| `src/infra/fastify/controllers/users/users.ts` | `UsersController`: takes the request, calls the use case or the query with the request, asks for the presenter of this request, calls the use case or the query, and returns what the presenter answers. No business rule. |
| `src/infra/fastify/presenters/users/users.ts` | `UsersPresenter`: built with the request and the reply, it is the only place that decides statuses and bodies, and it answers through the reply. |
| `src/infra/fastify/routes/v1/users/users.routes.ts` | The routes, as a `FastifyPluginAsyncZod`: each one names its zod schema, and the zod type provider validates the body (`400` when it fails) and types `request.body`. |
| `tests/unit/infra/fastify/presenters/users/users.test.ts` | One case per outcome: success, each declared error, and an unexpected failure. |

The server loads the `routes/` folder with `@fastify/autoload` (`src/main/server.ts`), so there is no list of routes to keep: the folder `v1/users/` is the prefix `/v1/users`. A test does not start the server: it builds the app with `createApp()`, registers the one routes plugin and calls it with `app.inject`, as in [`users.routes.test.ts`](../../tests/integration/infra/fastify/routes/v1/users/users.routes.test.ts).

The routes declare the schema and bind the controller method, with the type provider doing the validation:

```ts
const usersRoutes: FastifyPluginAsyncZod = async (app) => {
  const controller = container.resolve(UsersController)

  app.post(
    '/',
    { schema: { body: createUserSchema } },
    controller.create.bind(controller),
  )
}

export default usersRoutes
```

The presenter is where the manifest's `responses` become code: a `match` on the result, and a map from each declared error to its answer. It is built for each request, with the request and the reply:

```ts
export class UsersPresenter {
  private readonly http: HttpResponseHelper

  constructor(request: FastifyRequest, reply: FastifyReply) {
    this.http = new HttpResponseHelper(reply, request)
  }

  create(result: Result<number, Error>) {
    return result.match(
      (value) => this.http.created(value),
      (error) =>
        this.http.fromResultError(error, {
          EmailAlreadyInUse: (error: EmailAlreadyInUse) =>
            this.http.conflict(error.message),
          DEFAULT: () => this.http.serverError(),
        }),
    )
  }
}
```

The controller does not hold a presenter: it holds a factory, `PresenterFactory<UsersPresenter>`, and each method calls `this.makePresenter(request, reply)`. The factory is registered in the container (`src/main/container/index.ts`, generated with the repositories and the queries), so a presenter never outlives its request.

`fromResultError` picks the handler named like the class of the error, and `DEFAULT` answers anything else with a `500` (and logs the error with the request's logger), so an error you forgot to map never leaks as a success. `HttpResponseHelper` ([`helpers/response.ts`](../../src/infra/fastify/helpers/response.ts)) is hand-written: one method per status the manifest may use, each one sending through the reply.

## Edit it

- **A new outcome:** add a status with its `errors` under `responses`. The presenter and its test grow a case.
- **A new endpoint:** add a method; the controller, presenter, route and test grow with it.

## Create one

1. You need the [use case](use-case.md) or the [query](query.md), and the [DTO](dto.md) of what the request carries.
2. Create `manifests/<module>/controllers/<name>.yaml`, or add a method to an existing one.
3. `pnpm sync`. Nothing to write by hand: the route is live.

See [the tutorial](../tutorial.md#2-create-new-manifests).
