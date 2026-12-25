# Code Review Audit Report

**Project:** API Contract Testing Demo
**Date:** 25 December 2026
**Scope:** all source, tests, scripts, configuration and documentation in this repository

> **Read this first**
>
> - **Roadmap used.** The audit brief first named a roadmap that belongs to a separate project. Completion was checked against this project's own requirements brief (sections 3 to 22) instead.
> - **Independence.** The auditor is the same AI assistant that wrote this code. To offset that, findings come from running hostile inputs, load and injected faults, not from re-reading. An independent review is still advisable before production use.
> - **No application code was changed during the audit.** File hashes were identical before and after the checks.
> - **Updated after the audit.** BUG-01, BUG-02, PERF-01, PERF-02, CI-01 and CI-02 have since been fixed, and SEC-01 partly. Fixed parts are ~~struck out~~. See [Fixes since the audit](#fixes-since-the-audit). Everything else describes the audited version, including its line numbers.

## A. Executive summary

| Area                 | Assessment                                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overall health       | **7 / 10.** Sound as a demo. Not ready for production.                                                                                                                                                              |
| Code quality         | Good. Build, strict type check, lint and formatting are clean, with no suppressions in the code.                                                                                                                    |
| Security             | Weak for anything beyond a private computer: no authentication and no rate limiting. ~~It listens on every network interface.~~ It now listens on this computer only by default. No injection flaw or secret found. |
| Performance          | ~~With 200,000 customers, 40 parallel searches delayed an unrelated request to 6.6 seconds.~~ Fixed: the same request now takes under 0.02 seconds. Searches that match most customers are still slow.              |
| Testing              | All 106 tests passed at the time of the audit (117 now), but 5 of 7 deliberately injected faults went unnoticed. PostgreSQL has no automated tests.                                                                 |
| Production readiness | **Not ready.** ~~Four High findings must be fixed first.~~ One High finding remains: SEC-01.                                                                                                                        |

The four High findings, of which one is still open:

1. **SEC-01:** anyone who can reach the port can read, change and delete every customer. Partly fixed: by default the port is now reachable from this computer only.
2. ~~**BUG-01:** stopping the container cuts off requests in progress, so every deployment can lose work.~~ Fixed.
3. ~~**PERF-01:** a few dozen anonymous searches can stall the whole API.~~ Fixed.
4. ~~**BUG-02:** ordinary-looking text containing a null character causes a server error on PostgreSQL.~~ Fixed.

## Fixes since the audit

Each fix was checked by repeating the audit's own reproduction on PostgreSQL in Docker.

| Finding | What changed                                                                                                                               | Before                                                              | After                                                           |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------- |
| BUG-01  | The image runs Node directly. A separate `migrate` service applies migrations first.                                                       | Request in progress dropped; container exits with 1                 | Request completes with 201; container exits with 0 (three runs) |
| BUG-02  | One check rejects null characters and unpaired surrogates in every text field and parameter                                                | 500                                                                 | 422 for a body, 400 for a parameter                             |
| PERF-01 | Trigram indexes on the searched fields, no counting query when the first query already gives the total, and at most two searches at a time | Lookup during 40 searches: 6.57 s. Search with few matches: 1.33 s. | Lookup: 0.02 s or less. Search: 0.02 s.                         |
| PERF-02 | Indexes for city, country, first name, last name and update time                                                                           | Not indexed                                                         | Query plans use an index for each of them                       |

SEC-01 is partly fixed: the provider now listens on `127.0.0.1` unless `HOST` says otherwise. It stays open, and High, because there is still no authentication.

**CI-01 and CI-02** are fixed in the workflow file. Pull requests now check out the same commit that results are published under, and only the three steps that contact the broker receive its token. The workflow passes actionlint, and all of its commands except the broker steps passed in a Linux container. The pipeline's first run on GitHub passed, but it was made before these two fixes; they are confirmed only once they are pushed and run on a pull request. A pull request is therefore tested as written, not merged with the latest main branch; the run on `main` after merging covers that.

**What remains**

- A search that matches most customers must still count them all: 1.3 s alone, and up to 10 s when 40 run at once. Two-letter searches cannot use the trigram indexes and took 0.6 s. Other requests are no longer affected.
- The limit of two applies to each provider process. It protects other requests but does not replace rate limiting (SEC-02).
- SQLite has no trigram index, so searches there still read the whole table.
- BUG-11 is still open and now applies to the container too: a client that never finishes its request delays the stop until Docker's time limit.
- The container behaviour and the query plans were checked by hand. Automated tests cover the text check, the totals and the search limit.

## B. Project overview

**Stack:** Node.js 22.19+, TypeScript 5.9 (strict), Express 5, Prisma 6.19, SQLite or PostgreSQL, Ajv, Zod 4, Pact JS 17, oasdiff, Jest 30, Supertest, Pino, Docker, GitHub Actions.

**Architecture:** an npm workspaces monorepo with two applications that share no code.

| Module              | Responsibility                                                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `apps/provider`     | REST API: routes, validation, controllers, service, repository                                      |
| `apps/consumer`     | HTTP client and customer directory service; owns the Pact tests                                     |
| `docs/openapi.yaml` | Source of truth: request validators are compiled from it and the provider's types generated from it |
| `contracts`         | Generated Pact contract and the OpenAPI baseline of the last release                                |
| `scripts`           | Verification, validation, compatibility, broker and demo commands                                   |

**Not applicable:** there is no frontend, login, session, cookie or file upload, and the server makes no outgoing requests. Checks for re-rendering, bundle size, session handling, CSRF, upload handling and SSRF therefore have nothing to examine.

## C. Roadmap completion verification

| Roadmap task                      | Implementation status                         | Evidence                                                                                               | Issues identified                                                                                  | Assessment                                                         |
| --------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| §2 Technology stack               | Partially Implemented                         | All listed tools are in use                                                                            | Dependencies are not documented as requested (DOC-02)                                              | Minor gap                                                          |
| §3 Two independent applications   | Verified Complete                             | Both build and run separately; no shared imports                                                       | None                                                                                               | Good                                                               |
| §4 Customer model and validation  | Partially Implemented                         | All 12 fields present; validators come from the spec                                                   | ~~BUG-02~~, BUG-03, BUG-07                                                                         | Works for normal input                                             |
| §5 REST endpoints                 | Partially Implemented                         | All 7 endpoints respond as documented                                                                  | BUG-04, BUG-06                                                                                     | Search is wrong for some input                                     |
| §6 OpenAPI and Swagger UI         | Verified Complete                             | `validate:openapi` passes; UI rendered in a browser earlier in the project                             | DOC-03                                                                                             | Good                                                               |
| §7 Consumer contract tests        | Verified Complete                             | 16 interactions; all 13 requested scenarios present                                                    | Pact has no optional-field matcher; variants are used instead                                      | Good                                                               |
| §8 Provider verification          | Partially Implemented                         | `pact:verify` passes; fails when a response is broken                                                  | Provider URL cannot be configured (QUAL-02)                                                        | Core requirement met                                               |
| §9 Provider states                | Verified Complete                             | All 6 states, tested for repeatability and cleanup                                                     | None                                                                                               | Good                                                               |
| §10 OpenAPI validation of the API | Partially Implemented                         | Strict response checks in `openapi-response.ts`; route coverage test                                   | Not every response is checked, although the docs say so (DOC-01)                                   | Strong, but overstated                                             |
| §11 Backward compatibility        | Partially Implemented                         | All 10 requested change types classified and tested                                                    | GATE-01, GATE-02                                                                                   | Some breaking changes pass                                         |
| §12 Database integration          | Partially Implemented                         | Schema, migrations, seed and repository work on both databases                                         | TEST-02, ~~PERF-02~~                                                                               | PostgreSQL has manual checks only                                  |
| §13 Error handling                | Partially Implemented                         | One handler, one structure; causes are not exposed                                                     | ~~BUG-02~~, BUG-08                                                                                 | Good structure, two gaps                                           |
| §14 Folder structure              | Partially Implemented                         | Matches the brief closely                                                                              | `generate-pacts.ts` and `apps/consumer/pact/` absent; replaced by `test:consumer`                  | Acceptable deviation                                               |
| §15 Test framework                | Partially Implemented                         | All categories exist; 106 tests pass                                                                   | TEST-01, TEST-02                                                                                   | Needs stronger assertions                                          |
| §16 Pact Broker                   | Verified Complete                             | Publish, verify, record deployment and `can-i-deploy` ran against a real broker earlier in the project | CI-01 affects use in CI                                                                            | Not re-run during this audit                                       |
| §17 GitHub Actions                | ~~Unable to Verify~~ Verified Complete        | First run, on commit `00e59c4` on `main`, passed                                                       | Broker steps were skipped (no broker configured) and no pull request has run yet. ~~CI-01, CI-02~~ | ~~Must be run once~~ Good                                          |
| §18 Docker                        | ~~Incorrectly Implemented~~ Verified Complete | Images build; stack runs with PostgreSQL                                                               | ~~BUG-01~~                                                                                         | ~~Starts correctly, stops incorrectly~~ Starts and stops correctly |
| §19 Deliverables                  | Verified Complete                             | All 23 are present, subject to the gaps in this table                                                  | None beyond this table                                                                             | Good                                                               |
| §20 npm commands                  | Verified Complete                             | All 14 exist in `package.json`                                                                         | None                                                                                               | Good                                                               |
| §21 Demonstrations                | Partially Implemented                         | Scenarios 1 to 3 have commands and ran earlier in the project; the pipeline has passed on `main`       | A pipeline failing on an incompatible change (Scenario 4) has not been shown on GitHub             | Complete after one failing pull request                            |
| §22 Engineering standards         | Verified Complete                             | Strict compiler options; lint clean                                                                    | Minor items in section D                                                                           | Good                                                               |

**Result:** ~~8 verified complete, 11 partial, 1 incorrect, 1 unable to verify~~ 10 verified complete, 11 partial. None is missing.

## D. Code quality and linting findings

Build, lint, type check and formatting all pass. No `any`, `@ts-ignore`, `eslint-disable`, TODO or unused dependency was found in hand-written code.

| ID      | Severity      | Location                                                                 | Description                                                                              | Technical impact                                                           | Recommended solution                                        |
| ------- | ------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| QUAL-01 | Low           | `apps/provider/src/config/env.ts:6`; `apps/provider/prisma.config.ts:11` | `NODE_ENV` is validated but never used. `DB_PROVIDER` is used but never validated.       | A misspelt `DB_PROVIDER` silently selects SQLite                           | Remove `NODE_ENV`; reject unknown `DB_PROVIDER` values      |
| QUAL-02 | Low           | `apps/provider/tests/support/pact-verification.ts:74`                    | Verification always starts its own provider. The brief asks for a configurable base URL. | A deployed provider cannot be verified                                     | Accept a `PROVIDER_BASE_URL` and a state-setup URL          |
| DOC-01  | Medium        | `README.md:93`; `docs/openapi.yaml:9-10`                                 | Both claim that every response is validated against OpenAPI. Several tests do not do so. | Readers trust a guarantee that does not exist                              | Validate in a shared request helper, or correct the claim   |
| DOC-02  | Low           | `README.md`                                                              | The brief asks for all dependencies to be documented. Only the main tools are named.     | The reasons for the pinned versions and the two overrides are not recorded | Add a dependency table with purpose and reason for each pin |
| DOC-03  | Informational | `docs/openapi.yaml:21-23`                                                | Swagger UI always calls port 3000 or 3001, whatever `PORT` is                            | "Try it out" fails on any other port                                       | List a relative server URL (`/`) first                      |

## E. Security audit findings

**Checked with no problem found:** SQL injection (all queries go through Prisma parameters), prototype pollution (a `__proto__` key was rejected with 422), oversized bodies (rejected), leaked error details, hardcoded secrets, and script injection through JSON responses. `npm audit` reports 0 vulnerabilities in production dependencies.

| ID        | Severity   | Risk level basis  | Affected component                                                       | Description and impact                                                                                                                                                                                                                                                                                                                                                                             | Remediation                                                                                                           |
| --------- | ---------- | ----------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| SEC-01    | High       | Verified          | `apps/provider/src/app.ts:36`, `server.ts:10`                            | There is no authentication, ~~and the server listens on `0.0.0.0`~~ (fixed: `127.0.0.1` by default). ~~When run with `npm run dev`, anyone on the same network can reach it, unless a firewall blocks the port, and can read, change or delete personal data.~~ If the port is opened to a network, anyone there can read, change or delete personal data. The brief made authentication optional. | ~~Listen on `127.0.0.1` by default.~~ Add token authentication and per-operation authorization before any deployment. |
| SEC-02    | Medium     | Verified          | `apps/provider/src/app.ts:27-36`                                         | There is no rate limit: 300 rapid requests all succeeded. This makes data harvesting easy and worsens PERF-01.                                                                                                                                                                                                                                                                                     | Add a limit per client, stricter for search, and document status 429                                                  |
| SEC-03    | Medium     | Verified          | `apps/provider/src/app.ts:28`, `utils/logger.ts:6`                       | Request logs contain the full URL. Searching for an email address writes that address to the log.                                                                                                                                                                                                                                                                                                  | Log the path without the query string, or redact `q`                                                                  |
| ~~CI-02~~ | ~~Medium~~ | ~~By inspection~~ | ~~`.github/workflows/contract-testing.yml:20-24`~~                       | ~~The broker token is available to every step of the job, including `npm ci` and all third-party code it runs. A compromised package could read it.~~                                                                                                                                                                                                                                              | ~~Set the token only on the steps that contact the broker~~ **Fixed**                                                 |
| CI-03     | Low        | By inspection     | `contract-testing.yml:29,32,94`; `Dockerfile:3`; `docker-compose.yml:58` | Actions and images are referenced by movable tags, including `latest` for the broker                                                                                                                                                                                                                                                                                                               | Pin actions to commit hashes and images to digests                                                                    |
| DEP-01    | Low        | Verified          | Jest tooling                                                             | `npm audit` lists 10 moderate advisories, all in Jest's dependencies on `glob` and `minimatch`. They are not in production code.                                                                                                                                                                                                                                                                   | Update when Jest publishes a fixed release                                                                            |

## F. Performance and scalability findings

Measured during the audit with PostgreSQL in Docker and 200,000 customers. For current figures, see [Fixes since the audit](#fixes-since-the-audit).

| Request                                      | Time   |
| -------------------------------------------- | ------ |
| First page of customers                      | 0.24 s |
| Page 2,000 with 100 per page                 | 0.40 s |
| Search with few matches                      | 1.33 s |
| One lookup by ID during 40 parallel searches | 6.57 s |

These include a fixed connection overhead that also affects the fastest requests, so use them for comparison only. The lookup was not timed without load; no other single request except search took longer than 0.40 s.

| ID          | Severity   | Location                                                  | Description                                                                                                                                                 | Recommendation                                                                                       |
| ----------- | ---------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ~~PERF-01~~ | ~~High~~   | ~~`customer.repository.ts:39-51`~~                        | ~~Each search scans the whole table twice: once for the page and once for the total. Parallel searches occupy the database and block every other request.~~ | ~~Add PostgreSQL trigram indexes, a query timeout and a rate limit~~ **Fixed**                       |
| ~~PERF-02~~ | ~~Medium~~ | ~~`apps/provider/prisma/schema.prisma:30-31`~~            | ~~Only `status` and `createdAt` are indexed, but the API also filters by city and country and sorts by first name, last name and update time~~              | ~~Add indexes for the filters and sorts that are really used, or offer fewer sort fields~~ **Fixed** |
| PERF-03     | Low        | `customer.repository.ts:47`; `docs/openapi.yaml` (`Page`) | Page-number pagination reads and discards all earlier rows, and page 100,000 is allowed                                                                     | Offer cursor pagination for large data sets                                                          |
| PERF-04     | Low        | `apps/provider/src/app.ts:33`                             | The health check counts every customer. Its cost grows with the table, and it runs every few seconds.                                                       | Use `SELECT 1`                                                                                       |

No N+1 query was found. Listing uses exactly two queries.

## G. Bug and functional defect report

### ~~BUG-01 (High): stopping the container drops requests in progress~~

**Fixed**

- ~~Location: `Dockerfile:32`~~
- ~~Reproduce: start the image, send half of a `POST` body, run `docker stop`, then send the rest.~~
- ~~Expected: the request completes and the container exits with 0.~~
- ~~Actual: the connection closes without a response and the container exits with 1. The graceful shutdown in `server.ts:19-24` does not take effect.~~
- ~~Cause: the image starts through `npm start`. When `node dist/server.js` was started directly in the same image, the request returned 201 and the container exited with 0.~~
- ~~Fix: run migrations as a separate step, then use `CMD ["node", "dist/server.js"]`.~~

### ~~BUG-02 (High): some text causes a server error~~

**Fixed**

- ~~Location: `docs/openapi.yaml:327` (`Name`), `:342` (`OptionalText`) and the text query parameters~~
- ~~Reproduce on PostgreSQL: create a customer whose `firstName` is `a\u0000b`, or call `/customers/search?q=%00%00`.~~
- ~~Reproduce on either database: create a customer whose `firstName` contains a lone surrogate, `\ud800`.~~
- ~~Expected: 422 or 400.~~
- ~~Actual: 500 `INTERNAL_SERVER_ERROR`. SQLite accepts and stores the null character instead.~~
- ~~Impact: any caller can trigger errors and false alarms, and the two databases behave differently.~~
- ~~Fix: reject control characters and invalid Unicode in the spec's text patterns.~~

### Other defects

| ID     | Severity | Location                                    | Reproduce                                                      | Expected                        | Actual                                                                                     | Fix                                                      |
| ------ | -------- | ------------------------------------------- | -------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| BUG-03 | Medium   | `customer.repository.ts:56,70,78`           | `GET` an existing customer with its ID in upper case           | 200, or 400 if not allowed      | 404 "Customer not found". IDs with a `urn:uuid:` prefix also pass validation and give 404. | Convert to lower case; restrict the pattern              |
| BUG-04 | Medium   | `customer.repository.ts:89`                 | Search for `%%` or `__`                                        | Only customers with that text   | Every customer: the characters act as wildcards                                            | Escape `%`, `_` and `\`                                  |
| BUG-05 | Medium   | `customer.repository.ts:68-75`              | Update with an outdated `If-Match` header                      | 412                             | 200. Two people editing one customer silently overwrite each other.                        | Support `If-Match` with the ETag that is already sent    |
| BUG-06 | Low      | `customer.repository.ts:81-90`              | On SQLite, create "Élodie" and search `élodie`                 | One match, as on PostgreSQL     | No match: SQLite ignores case for ASCII letters only                                       | Document it, or store a normalised search column         |
| BUG-07 | Low      | `docs/openapi.yaml:327,342`                 | Create a customer with city `"   "` or name `"  Ana  "`        | Trimmed or rejected             | Stored unchanged                                                                           | Trim input; apply the non-blank pattern to optional text |
| BUG-08 | Low      | `error-handler.ts:18`; `customer.routes.ts` | Send a 200 kB body, or `POST /customers/{id}`                  | 413 and 405                     | 400 "The request could not be read" and 404 "Route not found"                              | Return and document 413 and 405                          |
| BUG-09 | Low      | `validate-request.ts:18`                    | `GET /customers?stauts=INACTIVE`                               | 400                             | 200 with unfiltered data, so a typing error looks like a valid result                      | Reject unknown query parameters                          |
| BUG-10 | Low      | `customer-api.client.ts:92`                 | Set the consumer's base URL to `http://gw/crm/`                | `http://gw/crm/api/v1/...`      | `http://gw/api/v1/...`: the path prefix is lost                                            | Join the paths instead of resolving an absolute one      |
| BUG-11 | Low      | `apps/provider/src/server.ts:19-24`         | Leave a request unfinished, then stop the process or container | Exit after a short grace period | Waits until it is killed (16 seconds with a 15-second limit)                               | Force connections closed after a timeout                 |

**No defect found in:** simultaneous creation with the same email. Ten parallel requests gave one 201 and nine 409s on both databases.

### Release-gate defects

| ID        | Severity   | Location                            | Description                                                                                                                                                                                                                                                                                       | Fix                                                                                                 |
| --------- | ---------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| GATE-01   | Medium     | `scripts/lib/compatibility.ts:89`   | Only oasdiff's highest level blocks a release. These changes passed: a stricter phone number pattern, a default page size of 5 instead of 20, a reversed default sort order, and removal of a documented 404. The first rejects requests that used to work; the next two change results silently. | Block pattern changes and default changes unless someone approves them explicitly                   |
| GATE-02   | Medium     | `contracts/openapi-baseline`        | The baseline can be edited in the same pull request as the breaking change, which makes the check pass. _By inspection._                                                                                                                                                                          | Compare with the main branch or the last release tag, and require an owner's review of the baseline |
| ~~CI-01~~ | ~~Medium~~ | ~~`contract-testing.yml:23-24,29`~~ | ~~On pull requests, GitHub checks out a temporary merge commit, but results are published under the branch's own commit. The broker would then vouch for code that was not the code tested. By inspection; the workflow has not run.~~                                                            | ~~Check out the branch commit explicitly, or publish only from pushes~~ **Fixed**                   |

## H. Testing and coverage assessment

### Commands executed

| Command                                                                               | Result                                                   |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `npm run build`, `lint`, `typecheck`, `format:check`                                  | Passed                                                   |
| Unit and integration suites                                                           | 68 passed                                                |
| `npm run test:contract`                                                               | 27 passed (16 consumer, 11 provider)                     |
| `npm run test:compatibility`                                                          | 11 passed                                                |
| `npm run pact:verify`, `validate:openapi`, `check:compatibility`, `db:check-postgres` | Passed                                                   |
| `npm audit --omit=dev`                                                                | 0 vulnerabilities                                        |
| `npm audit`                                                                           | 10 moderate, development only                            |
| Input, load and shutdown probes                                                       | Run on SQLite and PostgreSQL; results in sections E to G |

**Not executed during the audit:** the GitHub Actions workflow (it has since passed on `main`, before the CI-01 and CI-02 fixes) and a Snyk scan (not installed). The Pact Broker flow was not repeated during this audit.

### Coverage

Unit and integration tests together cover 82% of statements and 76% of branches. The contract tests exercise the consumer client further, but they are not part of that figure. `server.ts` and the consumer's `index.ts` have none.

### Injected faults

Coverage shows which lines run, not whether a test would notice a mistake. Seven faults were injected into a separate copy, and the unit and integration suites run against each.

| Fault                             | Result         |
| --------------------------------- | -------------- |
| Status filter ignored             | Caught         |
| Email not lower-cased on creation | Caught         |
| Country filter ignored            | **Not caught** |
| Email address not searched        | **Not caught** |
| Email not lower-cased by `PATCH`  | **Not caught** |
| Stable sort order removed         | **Not caught** |
| Security headers removed          | **Not caught** |

### Findings

| ID      | Severity | Description                                                                                                                      | Recommendation                                               |
| ------- | -------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| TEST-01 | Medium   | Five of seven injected faults went unnoticed. The `PATCH` fault would allow duplicate customers that differ only in letter case. | Add one test for each; consider Stryker for mutation testing |
| TEST-02 | Medium   | All automated tests use SQLite (`test-database.ts:28`), but Docker runs PostgreSQL. BUG-02 is an example of what this hides.     | Run the integration suite against PostgreSQL in CI           |
| TEST-03 | Low      | Coverage is not collected or enforced, and start-up and shutdown are untested                                                    | Add a coverage threshold and a container start/stop test     |

## I. Architecture and maintainability review

**Strengths**

- Validation rules exist once, in the OpenAPI document. An undocumented operation stops the provider from starting.
- Layers are clear and dependencies are passed in, so tests need no global mocking.
- The consumer keeps its own schemas, so a contract test can genuinely fail.
- Tests prove that the checks themselves can fail, not only that they pass.

**Weaknesses**

- The database type is fixed when Prisma's client is generated. Switching needs a regeneration, and tests fail if the wrong client is present. Using PostgreSQL everywhere would remove this problem along with TEST-02 and BUG-06.
- ~~Migrations run whenever the provider starts, which ties deployment to start-up and causes BUG-01.~~ Fixed for Docker: migrations are a separate step.
- The compatibility policy is code. Accepting a deliberate breaking change means editing the baseline, which leaves no record of who approved it.

## J. Dependency and configuration review

| Item                                      | Status                                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Production vulnerabilities                | None reported                                                                                                                               |
| Overrides for `effect` and `deepmerge-ts` | Needed to remove advisories in Prisma 6.19. `deepmerge-ts` is a major version above what Prisma asks for, so recheck at each Prisma update. |
| TypeScript 5.9 (7.1 available)            | Correct: the current test and lint tools do not support 7                                                                                   |
| Jest 30.4 (30.5 available)                | Deliberate: 30.5 brings more advisories                                                                                                     |
| Prisma 6.19                               | Two major versions behind; plan the upgrade                                                                                                 |
| Unused dependencies                       | None found                                                                                                                                  |
| Provider image                            | 645 MB. The consumer image is 248 MB. The migration tooling is probably a large part of the difference; this was not measured.              |

## K. Production readiness checklist

| Area        | Requirement                               | Status                                  |
| ----------- | ----------------------------------------- | --------------------------------------- |
| Security    | Authentication and authorization          | ❌ SEC-01                               |
| Security    | Rate limiting                             | ❌ SEC-02                               |
| Security    | Security headers                          | ✅ Present, but untested                |
| Security    | No secrets in the repository              | ✅                                      |
| Security    | Personal data kept out of logs            | ❌ SEC-03                               |
| Reliability | Graceful shutdown                         | ⚠️ ~~BUG-01~~, BUG-11                   |
| Reliability | Invalid input never causes a server error | ✅ ~~BUG-02~~ No known case remains     |
| Reliability | Protection against lost updates           | ❌ BUG-05                               |
| Performance | Other requests stay fast during searches  | ✅ ~~PERF-01~~                          |
| Testing     | All suites pass                           | ✅                                      |
| Testing     | Tested on the production database         | ❌ TEST-02                              |
| Deployment  | Images build and run as a non-root user   | ✅                                      |
| Deployment  | Pipeline has run successfully             | ✅ On `main`; not yet on a pull request |
| Deployment  | Contract and compatibility gates          | ⚠️ GATE-01, GATE-02, ~~CI-01~~          |
| Monitoring  | Structured logs with request IDs          | ✅                                      |
| Monitoring  | Metrics, tracing and alerts               | ❌ None (OPS-01)                        |

**OPS-01 (Informational):** there are no metrics or traces, so the stall in PERF-01 would be visible only in response times inside the logs.

## L. Prioritized remediation roadmap

### P0: critical, fix immediately

None. No Critical finding was identified.

### P1: high, fix before any production release

| Finding     | Action                                             | Complexity | Affected modules                                 |
| ----------- | -------------------------------------------------- | ---------- | ------------------------------------------------ |
| ~~SEC-01~~  | ~~Listen on `127.0.0.1` by default~~               | ~~Low~~    | ~~`server.ts`, `env.ts`, `Dockerfile`~~ **Done** |
| SEC-01      | Add authentication and authorization               | High       | Provider, OpenAPI, consumer, contract            |
| ~~BUG-01~~  | ~~Start Node directly and separate migrations~~    | ~~Low~~    | ~~`Dockerfile`, `docker-compose.yml`~~ **Done**  |
| ~~BUG-02~~  | ~~Reject control characters and invalid Unicode~~  | ~~Low~~    | ~~`openapi.yaml`, tests~~ **Done**               |
| ~~PERF-01~~ | ~~Add search indexes and limit parallel searches~~ | ~~Medium~~ | ~~Repository, migrations~~ **Done**              |
| SEC-02      | Add rate limiting                                  | Medium     | `app.ts`, OpenAPI                                |

### P2: medium, next development cycle

| Finding          | Action                                                      | Complexity | Affected modules                           |
| ---------------- | ----------------------------------------------------------- | ---------- | ------------------------------------------ |
| ~~CI-01, CI-02~~ | ~~Test and label the same commit; limit the token's reach~~ | ~~Low~~    | ~~Workflow~~ **Done**                      |
| GATE-01, GATE-02 | Tighten the policy; compare with the main branch            | Medium     | `compatibility.ts`, workflow               |
| TEST-01          | Add tests for the five undetected faults                    | Low        | Integration tests                          |
| TEST-02          | Run integration tests on PostgreSQL                         | Medium     | Test support, workflow                     |
| BUG-03, BUG-04   | Normalise IDs; escape wildcards                             | Low        | Repository, OpenAPI                        |
| BUG-05           | Support `If-Match`                                          | Medium     | Controller, repository, OpenAPI            |
| SEC-03           | Remove query strings from logs                              | Low        | `logger.ts`, `app.ts`                      |
| ~~PERF-02~~      | ~~Add the missing indexes~~                                 | ~~Low~~    | ~~Prisma schemas and migrations~~ **Done** |
| DOC-01           | Validate every response, or correct the claim               | Low        | Integration tests, README, OpenAPI         |

### P3: low, long-term

| Finding                | Action                                              | Complexity | Affected modules             |
| ---------------------- | --------------------------------------------------- | ---------- | ---------------------------- |
| BUG-06 to BUG-09       | Consistent search, trimming and status codes        | Medium     | Provider, OpenAPI            |
| BUG-10, BUG-11         | Fix the base URL and add a shutdown timeout         | Low        | Consumer client, `server.ts` |
| PERF-03, PERF-04       | Cursor pagination; cheaper health check             | Medium     | Provider, OpenAPI            |
| QUAL-01, QUAL-02       | Validate settings; configurable verification target | Medium     | Configuration, test support  |
| CI-03, DEP-01, TEST-03 | Pin versions; update Jest; enforce coverage         | Low        | Workflow, Docker, Jest       |
| DOC-02, DOC-03, OPS-01 | Dependency table, relative server URL, metrics      | Medium     | Documentation, provider      |

## M. Final assessment

| Item                    | Result                                                                           |
| ----------------------- | -------------------------------------------------------------------------------- |
| Codebase health         | **7 / 10**                                                                       |
| Roadmap accuracy        | ~~8~~ 10 of 21 areas fully verified; 11 partial. ~~1 incorrect, 1 unverifiable~~ |
| Critical                | 0                                                                                |
| High                    | ~~4~~ 1                                                                          |
| Medium                  | ~~13~~ 10                                                                        |
| Low                     | 14                                                                               |
| Informational           | 2                                                                                |
| **Open findings**       | ~~33~~ **27**                                                                    |
| Verdict as a local demo | **Ready**                                                                        |
| Verdict for production  | **Not ready**                                                                    |

**Blockers for production:** SEC-01, ~~BUG-01, BUG-02 and PERF-01~~.

**Recommended next steps**

1. ~~Fix the listen address, container command and text validation.~~ Done.
2. ~~Create a git repository, fix CI-01 and CI-02, and run the pipeline once.~~ Done. Push the fixes and open a pull request to exercise them.
3. Add the five missing tests and a PostgreSQL test run, so that later fixes are protected.
4. Decide whether this will remain a demo. Authentication and search scaling are worth building only if it will not.
