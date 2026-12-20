# Getting started

## You need

- Node.js 24 or newer
- [pnpm](https://pnpm.io)
- git (the generator uses `git merge-file` to merge your edits)
- Docker, only to run the API against a real Postgres (the tests do not need it)

## Install and test

```bash
pnpm install
pnpm test                # unit tests (generator and app)
pnpm test:integration    # repository and API, on PGlite (Postgres in memory)
pnpm typecheck
pnpm lint
```

## The commands

```bash
pnpm validate    # read the manifests and check the references; writes nothing
pnpm plan        # show what sync would apply; writes nothing
pnpm sync        # apply it: only what changed
pnpm get-references dto.core.PaginationDTO   # who uses a resource; writes nothing
```

On a clean checkout `pnpm plan` prints:

```text
  skip     35 resources unchanged
```

`pnpm plan --check` exits with 1 when `sync` would change something, which is how you would catch a manifest that nobody synced.

`pnpm get-references <kind>.<module>.<Name>` lists, one per line, the resources that use that one directly. Run it before you rename or remove a manifest. `pnpm get-references dto.core.PaginationDTO` prints `dto.users.ListUsersDTO`; `error.users.UserNotFound` is used by the controllers, a query and a use case. A DTO that extends another counts as using it. A name that does not exist is an error.

## Run the API

```bash
cp .env.example .env
docker compose up -d --build   # Postgres and the API: runs the migrations, then listens on :3000
```

Or run the API on your machine and keep only Postgres in Docker:

```bash
docker compose up -d postgres
pnpm migrate              # applies migrations/
pnpm dev                  # http://localhost:3000 (pnpm start runs it without watch)
```

Create a user:

```bash
curl -i -X POST localhost:3000/v1/users \
  -H 'content-type: application/json' \
  -d '{"name":"Ada Lovelace","email":"ada@example.com","password":"correct horse"}'
```

```text
HTTP/1.1 201 Created
{"ok":true,"data":1}
```

Send it again and the answer is `409` with `{"ok":false,"message":"Email already in use"}`. The use case does not look the e-mail up first: the unique constraint of the table refuses the second insert, so six requests with the same e-mail sent at once give one `201` and five `409`; a password shorter than 8 characters gets `400` with the list of `issues` (`keyword`, `instancePath`, `message`).

Place an order for that user with two tags. Tags have no route here, so insert them first (`docker compose exec postgres psql -U postgres yaml_as_code -c "insert into orders.tags (label) values ('gift'), ('urgent')"`):

```bash
curl -i -X POST localhost:3000/v1/orders \
  -H 'content-type: application/json' \
  -d '{"code":"ORD-00000001","total":"19.90","userId":1,"tagIds":[1,2]}'
```

It answers `201` with the id of the order and fills `orders.order_tags`; an unknown user or tag is `404` and a repeated code is `409` (sent at once, one wins and the others roll back, tags included).

## Where to look first

1. [`manifests/users/use-cases/create-user.yaml`](../manifests/users/use-cases/create-user.yaml): the manifest.
2. [`src/modules/users/use-cases/create-user.ts`](../src/modules/users/use-cases/create-user.ts): the generated class, with the body written by hand.
3. [`.generator/state.json`](../.generator/state.json): what the tool remembers.

Then read [How it works](how-it-works.md) or go straight to the [tutorial](tutorial.md).
