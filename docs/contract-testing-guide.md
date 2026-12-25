# Contract testing guide

## Which check finds what

| Problem                                                       | Found by                   |
| ------------------------------------------------------------- | -------------------------- |
| The provider breaks something a known consumer uses           | Pact verification          |
| The API changes in a way that could break an unknown consumer | OpenAPI comparison         |
| The API returns something that its document does not describe | Integration tests          |
| A route exists but is not documented, or the reverse          | `openapi-coverage.test.ts` |
| An OpenAPI example or generated model is out of date          | `npm run validate:openapi` |

Pact alone is not a compatibility check. It knows only the interactions that consumers wrote down.
Run `npm run demo:breaking-change` to see a breaking change that Pact correctly ignores.

## How the contract is made and verified

1. [customer-api.pact.test.ts](../apps/consumer/tests/contract/customer-api.pact.test.ts) describes
   each request the consumer sends and the response it needs. The real `CustomerApiClient` runs
   against Pact's mock server.
2. If the tests pass, Pact writes
   `contracts/pacts/customer-consumer-customer-provider.json`. The file is committed, so the
   provider can be verified without running the consumer's tests.
3. Verification starts the real provider on a free port with an empty database, replays every
   request and compares the responses.

### Matching rules

Values that vary are matched by type or pattern: UUIDs, email addresses, dates, strings, numbers
and arrays. Error codes are matched exactly, because the consumer makes decisions based on them.
Error messages are not.

Two details to know when you add an interaction:

- A header pattern must match the whole value. `^application/json` does not match
  `application/json; charset=utf-8`; `^application/json.*$` does.
- Pact has no "optional" matcher. Describe each variant in its own interaction, as the tests do for
  a customer whose optional fields are `null`.

The contract leaves out `address` and `updatedAt` because the consumer does not use them. Adding
fields "for completeness" would block provider changes that harm nobody.

### Provider states

[provider-states.ts](../apps/provider/tests/support/provider-states.ts) prepares the data for each
interaction. Every state empties the table before and after, so order does not matter.

| State                        | Data                              | Parameters                  |
| ---------------------------- | --------------------------------- | --------------------------- |
| `customer exists`            | One active customer               | `id`                        |
| `customer already exists`    | One customer with the given email | `email`                     |
| `customer is active`         | One active customer               | `id`                        |
| `customer is inactive`       | One inactive customer             | `id`, `onlyMandatoryFields` |
| `customer does not exist`    | None                              |                             |
| `customer database is empty` | None                              |                             |

## Status codes

| Code | Meaning                                                                       |
| ---- | ----------------------------------------------------------------------------- |
| 400  | The request could not be interpreted: bad UUID, bad parameter, malformed JSON |
| 404  | The customer or route does not exist                                          |
| 409  | The email address belongs to another customer                                 |
| 422  | The JSON body was understood but breaks a validation rule                     |
| 500  | Unexpected failure; the cause is logged and not returned                      |

Text that contains the null character or an unpaired Unicode surrogate is rejected with 400 in a
parameter and 422 in a body, because databases cannot store it. This is checked in one place,
[unstorable-text.ts](../apps/provider/src/validators/unstorable-text.ts), and not as a pattern in
the OpenAPI schemas: adding a pattern to a published field counts as a breaking change.

## Compatibility rules

[oasdiff](https://github.com/oasdiff/oasdiff) finds the differences and decides whether a release
is blocked. This project adds a label that separates changes that break every consumer from those
that depend on how a consumer is written.

| Change                                | Label                | Release |
| ------------------------------------- | -------------------- | ------- |
| Add optional response field           | Compatible           | Allowed |
| Add required response field           | Potentially breaking | Allowed |
| Remove response field                 | Potentially breaking | Blocked |
| Rename response property              | Breaking             | Blocked |
| Change string to number               | Breaking             | Blocked |
| Change HTTP status code               | Potentially breaking | Blocked |
| Add optional request field            | Compatible           | Allowed |
| Make optional request field mandatory | Breaking             | Blocked |
| Remove supported enum value           | Breaking             | Blocked |
| Add response enum value               | Potentially breaking | Blocked |

OpenAPI cannot express a rename. A field removed and another added in the same response is treated
as one. `npm run test:compatibility` proves each row and writes
`reports/compatibility-scenarios.html`.

## Changing the API

1. Edit `docs/openapi.yaml`.
2. Run `npm run openapi:types`. The compiler then points at code that no longer fits.
3. Update the provider and its tests.
4. Run `npm run validate:openapi`, `npm run check:compatibility` and `npm test`.
5. After the release, copy `docs/openapi.yaml` to `contracts/openapi-baseline/openapi.yaml`. Do
   this only for a released version: the baseline is what consumers are using.

If a breaking change is necessary, add it as a new API version (`/api/v2`) and keep the old one until
its consumers have moved.

After changing a Prisma model, run `npm run db:sync-postgres` and add a migration for each database:

- SQLite: set `DATABASE_URL=file:./dev.db` and run `npx prisma migrate dev` in `apps/provider`.
- PostgreSQL: set `DB_PROVIDER` and `DATABASE_URL`, then run the same command.

## Working with a Pact Broker

A broker stores contracts and verification results, and records which version runs where. With that
it can answer whether a version is safe to deploy.

| Variable                               | Purpose                                   |
| -------------------------------------- | ----------------------------------------- |
| `PACT_BROKER_BASE_URL`                 | Address; empty means "use the local file" |
| `PACT_BROKER_TOKEN`                    | Token of a hosted broker                  |
| `CONSUMER_VERSION`, `PROVIDER_VERSION` | Unique version, normally the commit hash  |
| `GIT_BRANCH`                           | Branch the version was built from         |
| `PACT_ENVIRONMENT`                     | Target environment; defaults to `test`    |

The usual order in a pipeline:

1. Consumer: `test:consumer`, then `pact:publish`.
2. Provider: `pact:verify` with `CI=true`, which publishes the result.
3. Before a deployment: `pact:can-i-deploy -- consumer` or `-- provider`.
4. After a deployment: `pact:record-deployment -- consumer` or `-- provider`.

Deploy the provider first. `can-i-deploy` refuses a consumer until a compatible provider version is
recorded in the same environment.

`npm run test:provider` always uses the local contract. It breaks the provider on purpose to prove
that mismatches are found, and those results must never reach a broker.
