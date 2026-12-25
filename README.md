# API Contract Testing Demo

A Customer Management API and an application that consumes it, showing two complementary ways to
stop breaking API changes before release:

- **Pact** checks that the provider still does what its known consumers rely on.
- **OpenAPI comparison** checks that the published API stays compatible for everyone else.

Built with Node.js, TypeScript, Express, Pact JS, OpenAPI 3.0, Prisma, Jest and Supertest.

## Quick start

You need Node.js 22.19 or later. Docker is not required.

```bash
npm install
npm run dev
```

`npm run dev` creates and seeds a local SQLite database, then starts the provider:

| What         | Where                                    |
| ------------ | ---------------------------------------- |
| API          | <http://localhost:3000/api/v1/customers> |
| Swagger UI   | <http://localhost:3000/api-docs>         |
| OpenAPI JSON | <http://localhost:3000/api-docs.json>    |
| OpenAPI YAML | [docs/openapi.yaml](docs/openapi.yaml)   |

With the provider running, start the consumer in a second terminal. It registers, finds,
deactivates and removes a customer:

```bash
npm run build
npm run start:consumer
```

## Demonstration

No server needs to be running. Each demo starts its own provider and never edits your files.

| Scenario                  | Command                        | What you see                                                                                |
| ------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------- |
| 1. Successful contract    | `npm run demo:success`         | Consumer tests generate the contract and the provider passes verification                   |
| 2. Contract mismatch      | `npm run demo:mismatch`        | `email` becomes `emailAddress`; verification names every broken interaction                 |
| 3. Backward compatibility | `npm run demo:breaking-change` | `address` is renamed; Pact passes because no consumer uses it, OpenAPI comparison blocks it |
| 4. CI/CD                  | Open a pull request            | The workflow runs every check and fails on a mismatch or a breaking change                  |

To see the real checks fail, change something yourself:

- In `toCustomer` in
  [customer.repository.ts](apps/provider/src/repositories/customer.repository.ts), replace
  `row.status` with `'UNKNOWN'`, then run `npm run pact:verify`.
- Remove `INACTIVE` from `CustomerStatus` in [docs/openapi.yaml](docs/openapi.yaml), then run
  `npm run check:compatibility`.

## Architecture

```mermaid
flowchart LR
  consumer[Consumer] -- Pact tests --> contract[(Pact contract)]
  contract -- verification --> provider[Provider]
  spec[docs/openapi.yaml] -- validators and types --> provider
  spec -- compared with --> baseline[(Released baseline)]
  provider --> database[(SQLite or PostgreSQL)]
```

| Folder                                                   | Contents                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------- |
| [apps/consumer](apps/consumer)                           | Consumer application and the Pact tests that write the contract |
| [apps/provider](apps/provider)                           | Express API, Prisma schema and all provider tests               |
| [contracts/pacts](contracts/pacts)                       | Generated Pact contract                                         |
| [contracts/openapi-baseline](contracts/openapi-baseline) | The OpenAPI document of the last release                        |
| [docs](docs)                                             | OpenAPI document and the contract testing guide                 |
| [scripts](scripts)                                       | Verification, validation, compatibility, broker and demos       |
| `reports`                                                | HTML and JSON reports, created when checks run                  |

The OpenAPI document is the single source of truth. The provider compiles its request validators
from it, and its TypeScript models are generated from it. The consumer deliberately keeps its own
Zod schemas: sharing them would let both sides be wrong in the same way.

The [contract testing guide](docs/contract-testing-guide.md) explains these decisions, the
provider states and how to change the API.

## Commands

| Command                               | Purpose                                                             |
| ------------------------------------- | ------------------------------------------------------------------- |
| `npm run dev`                         | Migrate, seed and run the provider with reload                      |
| `npm run build`, `npm start`          | Compile both applications; migrate and run the compiled provider    |
| `npm run start:consumer`              | Run the compiled consumer against a running provider                |
| `npm test`                            | Run every test suite                                                |
| `npm run test:unit`                   | Services, controllers, repository, validation, error handling       |
| `npm run test:integration`            | API with a real database; every response is checked against OpenAPI |
| `npm run test:consumer`               | Consumer Pact tests; writes the contract                            |
| `npm run test:provider`               | Provider verification, mismatch detection and provider states       |
| `npm run test:contract`               | Both of the above                                                   |
| `npm run test:compatibility`          | Baseline check and the classification of ten kinds of change        |
| `npm run pact:verify`                 | Provider verification with a report; uses the broker if configured  |
| `npm run validate:openapi`            | Structure, completeness, examples and generated types               |
| `npm run check:compatibility`         | Compare the OpenAPI document with the released baseline             |
| `npm run openapi:types`               | Regenerate the provider's models after an OpenAPI change            |
| `npm run db:migrate`, `db:seed`       | Apply migrations; seed an empty database                            |
| `npm run db:sync-postgres`            | Regenerate the PostgreSQL schema after a model change               |
| `npm run typecheck`, `lint`, `format` | Code quality                                                        |

## Configuration

Everything has a default. To change one, copy [.env.example](.env.example) to `.env`.

### PostgreSQL instead of SQLite

Prisma generates its client for one kind of database, so switching takes three steps:

1. Set `DB_PROVIDER=postgresql` and `DATABASE_URL=postgresql://...` in `.env`.
2. Run `npm run db:generate`.
3. Run `npm run db:migrate`.

The migrations enable the `pg_trgm` extension, which is included with PostgreSQL 13 and later. The
owner of the database may enable it.

The tests always use SQLite. Comment out `DB_PROVIDER` and run `npm run db:generate` again before
running them.

### Docker

Set `POSTGRES_PASSWORD` in `.env`, then:

```bash
docker compose up --build -d        # provider and PostgreSQL
docker compose run --rm consumer    # run the consumer against it
docker compose down                 # stop; add --volumes to delete the data
```

Compose runs three steps in order: PostgreSQL starts, the `migrate` service applies pending
migrations and exits, and then the provider starts. When the provider is stopped, it finishes the
requests in progress first.

Outside Compose, the image does not migrate the database by itself. Run
`docker run --rm -e DATABASE_URL=... api-contract-testing-demo-provider npm run db:migrate` before
starting a new version.

## Pact Broker

The broker is optional. Without it, the contract is read from `contracts/pacts`. To try one
locally:

```bash
docker compose --profile broker up -d pact-broker
```

Set `PACT_BROKER_BASE_URL=http://localhost:9292`, `CONSUMER_VERSION=1.0.0` and
`PROVIDER_VERSION=1.0.0` in `.env`, then:

```bash
npm run pact:publish                         # publish the contract
npm run pact:verify                          # verify the contracts held by the broker
npm run pact:can-i-deploy -- provider        # is this version safe to deploy?
npm run pact:record-deployment -- provider   # tell the broker that it was deployed
```

Verification results are published only when `CI=true`, so a developer's computer cannot mark a
version as verified. Until then `can-i-deploy` answers "no". The guide has the details.

For a hosted broker, set `PACT_BROKER_TOKEN` as well. In GitHub Actions, add
`PACT_BROKER_BASE_URL` and `PACT_BROKER_TOKEN` as repository secrets; the broker steps are skipped
while they are missing.

## Search and performance

- Filters and sort orders are indexed on both databases.
- On PostgreSQL, searches of three or more characters use trigram indexes. SQLite has no equivalent
  and reads the whole table, which is fine for demo data.
- Each provider process runs at most two searches at a time and queues the rest, so searches cannot
  hold up other requests. Searches that match most customers remain slow on large tables, because
  the total has to be counted.

## Scope

- The [audit report](CODE_REVIEW_AUDIT_REPORT.md) lists the known issues and what has been fixed.

- The API has no authentication. It therefore listens on `127.0.0.1` only, both locally and through
  Docker Compose. Add authentication before you set `HOST=0.0.0.0` or publish the port more widely.
- `npm run check:compatibility` compares documents. Integration tests are what prove that the
  running API matches its document.
