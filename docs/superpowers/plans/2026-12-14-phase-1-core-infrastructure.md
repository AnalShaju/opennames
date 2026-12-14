# DomainKit Phase 1 — Core Infrastructure Implementation Plan

> **For implementation after approval:** Use Superpowers `executing-plans` to work through the checkboxes in order. Explain the purpose of each step before changing files, show a small example of the data flowing through it, and walk through what its tests proved before moving on. This document is the approval checkpoint.

**Goal** — Run all six DomainKit lookups through a shared core, a locally installable CLI, and a local Streamable HTTP MCP server. Give compatible agents a `SKILL.md` that explains how to use the local setup.

**Architecture** — The CLI and MCP server translate their inputs into calls to the same TypeScript engine. The engine validates inputs, consults the right public data source, and turns replies into consistent JSON. The Agent Skill tells a compatible agent how to use the CLI or MCP. It contains instructions for the agent.

**Stack** — Node.js 22+, TypeScript, native Fetch, Zod, tldts, p-limit, an in-memory `Map`, npm/npx, tsup, Vitest, and the official TypeScript MCP SDK and Inspector.

**Spec** — [DomainKit PRD](../../../PRD.md), especially §§4–12. The project currently has the PRD and local Codex skills. Phase 1 starts with a new TypeScript package.

**Local environment** — The workspace currently has Node.js 24.15.0 and npm 11.12.1. Use the installed runtime for incremental checks and verify Node 22 separately before Phase 1 sign-off.

## Architecture in plain English

```text
Agent Skill (setup and usage instructions)
       ├── CLI (terminal commands) ──┐
       └── MCP (agent tool calls) ───┴──> Shared core ──> IANA → Registry RDAP
                                                     ├──> npm and PyPI
                                                     └──> WHOIS adapter, when enabled
```

- **One npm package with separate entry points.** Start with a single package, one CLI executable, and a separate local MCP server entry. One build and one set of lookup tests are enough. A field fixed in the engine then appears in both integrations.
- **A provider is the part that talks to one service.** IANA supplies a directory of RDAP servers. RDAP is the registry's structured domain lookup service. For `example.com`, the engine finds the `.com` service through IANA, asks it about `example.com`, and translates its answer into DomainKit's fields. npm and PyPI each have a known URL. WHOIS is an older text-based service that needs a registry-specific parser. [IANA bootstrap standard](https://datatracker.ietf.org/doc/html/rfc9224), [RDAP queries](https://www.rfc-editor.org/rfc/rfc9082.html)
- **Validation and reliability live in the core.** TypeScript checks our own code, Zod checks data that arrives while the program is running, and tldts helps identify the registrable part of a name such as `example.co.uk`. p-limit controls how many upstream requests run at once. A `Map` holds recent answers in memory so repeated lookups cost fewer requests. [tldts](https://github.com/remusao/tldts)
- **MCP is a doorway for agents.** Stateless Streamable HTTP lets each request stand on its own. Use the stable v2 official SDK with its Node adapter and `node:http`. Its HTTP handler can serve older stateless MCP clients from the same tool definitions. The local server can still reuse the engine's cache across requests. [Official SDK](https://github.com/modelcontextprotocol/typescript-sdk), [Stateless HTTP handler](https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28)

## Planned interfaces and behavior

| Core function | CLI command | MCP arguments |
| --- | --- | --- |
| `domainLookup(domain: string): Promise<LookupResult<DomainData>>` | `domain-lookup example.com` | `{ domain }` |
| `domainBulk(input: BulkInput): Promise<DomainBatch \| InvalidResult>` | `domain-bulk example.com example.org` or `domain-bulk --name example --tlds com,org` | `{ domains }` or `{ name, tlds }` |
| `npmLookup(name: string): Promise<LookupResult<NpmData>>` | `npm-lookup @scope/package` | `{ name }` |
| `pypiLookup(name: string): Promise<LookupResult<PyPiData>>` | `pypi-lookup requests` | `{ name }` |
| `nameCheck(input: NameCheckInput): Promise<NameCheckResult \| InvalidResult>` | `name-check example [--tlds com,org]` | `{ name, tlds? }` |
| `supportedTlds(): Promise<SupportedTldsResult>` | `supported-tlds` | `{}` |

MCP advertises the six underscored tool names from the PRD. `BulkInput` is `{ domains: string[] } | { name: string; tlds: string[] }`. `NameCheckInput` is `{ name: string; tlds?: string[] }`. `DomainBatch` is `{ results: LookupResult<DomainData>[] }` in input order. `NameCheckResult` is `{ domains: LookupResult<DomainData>[]; npm: LookupResult<NpmData>; pypi: LookupResult<PyPiData> }`; each result carries its own status. A malformed envelope, empty batch, or over-limit batch returns one `InvalidResult` with no provider calls. A well-formed batch preserves valid results when an individual name is invalid or an upstream service fails.

Expose the six methods on `createEngine(options?: EngineOptions): Engine`. `EngineOptions` has optional `fetch: typeof globalThis.fetch`, `now: () => number` (Unix milliseconds), and `whois: WhoisProvider`. The CLI and local MCP listener each instantiate the engine once. Tests can supply a fake Fetch and a fixed clock without replacing globals.

Each individual result carries `input`, `normalizedName` (nullable), `status`, `data` (nullable), `sourceUrls` (empty when no source was contacted or consulted), and `checkedAt` (UTC ISO timestamp). Failure results include a short `reason`; `rate_limited` may include `retryAfterSeconds`. `InvalidResult` uses status `invalid`, `data: null`, and a bounded string or `null` for `input` when the request cannot be represented as a single string. Domain data contains `registrar`, `createdAt`, `expiresAt`, `ageDays` (whole days at `checkedAt`), and `nameservers`. npm data contains `name`, `version`, `description`, and `repositoryUrl`. PyPI data contains `name`, `version`, `summary`, `requiresPython`, and `projectUrls`. Use `null` for missing scalar metadata, `null` for an omitted nameserver list, and `{}` for omitted PyPI project URLs. Do not return raw registry responses or follow links found in package metadata.

| Status | When to return it |
| --- | --- |
| `registered` / `exists` | A matching registration or package record was returned. Individual fields may be absent. |
| `not_found` | The provider answered that the record was missing. Require a recognizable negative response from the expected endpoint or a verified WHOIS no-match pattern. This status is never a purchase or publishing guarantee. |
| `unsupported` | A successful IANA directory lookup supplied no applicable RDAP endpoint and there is no verified WHOIS fallback for the extension. |
| `rate_limited` | A provider returned HTTP 429. Parse `Retry-After` when present and valid. |
| `invalid` | The requested input does not pass validation. |
| `unknown` | A request timed out, a service returned an unusable reply, or there was another error that left the lookup inconclusive. A failed bootstrap refresh does not establish that an extension is unsupported. |

`SupportedTldsResult` returns `{ tlds: [{ tld, method }], sourceUrls, checkedAt }`, where `method` is `rdap` or `whois`. Sort and deduplicate using RDAP when both methods exist. On bootstrap failure, carry a top-level `status` of `unknown` or `rate_limited` plus `reason`, and include only any independently verified WHOIS entries. This exposes the partial coverage without implying the list is complete.

### Proposed defaults for approval

- Allow 25 domains per batch or multi-TLD request, at most five concurrent upstream operations per engine, and five seconds per upstream operation, including reading the reply. The limit belongs to the shared engine so simultaneous MCP requests share it. Read `Retry-After`; leave retrying to a later lookup.
- Cache confirmed records and provider-confirmed misses for 60 seconds, up to 1,000 lookup entries. Cache one validated IANA directory for one hour. Repeated lookups with the same normalized key share an in-flight request. Cache hits keep the original `checkedAt`. Errors and rate limits can be retried by a new call.
- Use `.com`, `.net`, and `.org` for `name_check` when the caller leaves out TLDs. Keep the caller's order for explicit lists. `name_check` validates names independently for domains, npm, and PyPI so an invalid domain label can still yield package results. Keep a single MCP endpoint at `http://localhost:3000/mcp`, bound to loopback.
- Treat the public package name and WHOIS coverage as release decisions. Use `domainkit` as the local command. Keep WHOIS disabled unless Phase 1 verifies a registry-specific server and both positive and negative response patterns. The parser and transport can be checked locally with injected fixtures even if no extension qualifies.

For each behavior below, write the test first, run it to observe the expected failure, implement the smallest change that satisfies it, and rerun it before moving on.

## Task 1 — Project setup and input contract

**Files** — `package.json`, `package-lock.json`, `tsconfig.json`, `tsup.config.ts`, `.gitignore`, `src/core/types.ts`, `src/core/validation.ts`, `src/core/index.ts`, `tests/validation.test.ts`.

- [x] Set up an ESM TypeScript package with `engines.node` `>=22`, `npm run typecheck`, `npm test` (Vitest in run mode), and `npm run build` (tsup). Create the lockfile. Add dependencies as their task uses them. Confirm dependency engine requirements against Node 22 before locking.
- [x] Write failing tests for `normalizeDomain`, `normalizeTld`, `normalizeNpmName`, and `normalizePyPiName`. Expect `EXAMPLE.CO.UK.` → `example.co.uk`, `bücher.de` → `xn--bcher-kva.de`, and `.ORG` → `org`. Reject a URL, IP address, bare public suffix, or subdomain in `domain_lookup` without querying a parent name. Assert that a syntactically valid name under an unknown suffix can reach provider discovery. Cover `@scope/package`, package versions supplied as input, and the PyPI normalization `Friendly_Bard` → `friendly-bard`.
- [x] Implement the result types and `normalize*(input: string): string | null`. Validate DNS labels and lengths on the ASCII hostname, use tldts with ICANN suffix handling for registrable-domain checks, and validate each registry's name rules before URL construction. Preserve npm name spelling. Wire `src/core/index.ts` as the public entry for the shared core. Run `npm test -- tests/validation.test.ts` and `npm run typecheck`. [PyPI naming rules](https://packaging.python.org/en/latest/specifications/name-normalization/)

**Task 1 verification** — 17 valid-input tests failed against the placeholder. All 68 validation tests passed after implementation. Tests and type checking passed on Node 24.15.0 and on Node 22.0.0. The build and a package import check also passed on Node 22.0.0. Vitest uses Vite 6 to support the Node 22.0.0 floor. Task 4 owns npm URL encoding so it happens where the request is built.

## Task 2 — Shared request handling and IANA directory

**Files** — `src/core/http.ts`, `src/core/cache.ts`, `src/core/providers/iana.ts`, `tests/http-cache.test.ts`, `tests/iana.test.ts`.

- [x] Write failing tests that use injected Fetch and a test clock. Assert that a slow response body times out, `429` preserves a valid `Retry-After`, malformed JSON fails safely, no more than five requests run at once, parallel identical calls share one request, and an expired cached result is fetched again. Test a failed call followed by a successful retry.
- [x] Implement shared Fetch, `Map` caching, and request limiting. Preserve HTTP status and source URL for provider-specific classification. Give each upstream operation one deadline and release limiter slots on every failure. Accept the clock and Fetch in the shared HTTP context so the engine can pass them through when it is wired up in Task 3.
- [x] Write IANA fixtures covering a base URL with a path, multiple bases, a case-insensitive label match, the longest matching DNS suffix, and a malformed or unavailable `dns.json`. Implement `createIanaProvider(context)` with `load()` returning a validated directory and `findRdapBase(directory, domain)` returning a base URL or `null`. Prefer HTTPS and preserve the registry's path. Keep directory failure distinct from a successful directory with no match. Run `npm test -- tests/http-cache.test.ts tests/iana.test.ts`. [IANA DNS bootstrap](https://data.iana.org/rdap/dns.json), [Bootstrap matching](https://datatracker.ietf.org/doc/html/rfc9224)

**Task 2 verification** — 21 tests failed against the placeholders. All 29 Task 2 test cases then passed on Node 24.15.0. All 97 project tests, type checking, and the build passed on Node 22.0.0. A separate live IANA check resolved `example.com` to its registry base URL and reused the same directory on a second call. Individual domain result caching will be wired into the lookup in Task 3 using this shared cache.

## Task 3 — One domain and supported extensions

**Files** — `src/core/providers/rdap.ts`, `src/core/domain.ts`, `src/core/index.ts`, `tests/domain.test.ts`, `tests/supported-tlds.test.ts`.

- [ ] Write failing tests for a matching RDAP domain, redacted or missing registrar/dates, nameservers, invalid dates, and an answer for a different domain. Assert the mapped registrar and UTC dates, age at a fixed clock time, and `null` for unavailable metadata. A recognizable RDAP 404 maps to `not_found`. A generic HTML 404, timeout, 403, 500, or unrelated object maps to `unknown`. A 429 maps to `rate_limited`. A valid directory with no endpoint maps to `unsupported`; a failed directory maps to `unknown` or `rate_limited`.
- [ ] Implement `lookupRdap(baseUrl, domain)` using `domain/{fqdn}` and normalizing the registry JSON from domain events, registrar-role entities, and nameserver records. Limit any redirect chain to HTTPS on IANA-listed RDAP service hosts, under the same deadline. Treat rejected redirects as `unknown`. Unit test that an unapproved redirect is never followed.
- [ ] Expose `domainLookup` and `supportedTlds` from the engine. Test the sorted extension list, source URL and timestamp, and that a bootstrap failure never looks like a complete empty list. Run `npm test -- tests/domain.test.ts tests/supported-tlds.test.ts`. [RDAP response fields](https://www.rfc-editor.org/rfc/rfc9083.html)

## Task 4 — npm and PyPI lookups

**Files** — `src/core/providers/npm.ts`, `src/core/providers/pypi.ts`, `src/core/index.ts`, `tests/npm.test.ts`, `tests/pypi.test.ts`.

- [ ] Write failing fixtures for an npm scoped package and a PyPI name alias. Assert npm selects `dist-tags.latest` and that version's metadata, PyPI uses the normalized project URL and reads `info`, and missing optional fields preserve `exists`. A valid HTTP 200 body must identify the requested project. Test a provider-confirmed 404, an unexpected HTML error, HTTP 429, and network failure on both providers. Assert metadata links, even if they point to a local address, are returned only as data and never requested.
- [ ] Implement and export `npmLookup` and `pypiLookup`. Use the fixed public registry origins and encode the npm name, including the slash in a scoped name, as one URL path segment. Parse known fields, use the common status mapping, and keep the metadata required by the PRD. Run `npm test -- tests/npm.test.ts tests/pypi.test.ts`. [npm registry metadata](https://github.com/npm/registry/blob/main/docs/responses/package-metadata.md), [PyPI JSON API](https://docs.pypi.org/api/json/)

## Task 5 — Bulk, multi-TLD, and unified name checks

**Files** — `src/core/composite.ts`, `src/core/index.ts`, `tests/composite.test.ts`.

- [ ] Write failing tests for `domainBulk` with out-of-order replies, duplicates, mixed statuses, mixed-case suffixes, and malformed or oversized input. Expect results in input order, one upstream request per normalized duplicate, and zero upstream requests for a rejected batch. Test `nameCheck` with one failed registry, a package-valid name that is invalid as a domain label, and both default and custom TLD lists.
- [ ] Implement the two functions by calling the existing single-source functions, with the shared limiter bounding the actual I/O. Keep individual results when other calls fail. Map one bare label over multiple extensions through the existing `domain_bulk` tool so the product exposes exactly six tools. Run `npm test -- tests/composite.test.ts` and `npm run typecheck`.

## Task 6 — Optional WHOIS fallback

**Files** — `src/core/domain.ts`, `src/core/providers/whois.ts`, `src/runtime/node-whois.ts`, `tests/whois.test.ts`, `tests/domain.test.ts`, `tests/supported-tlds.test.ts`.

- [ ] Add fixtures for a registry-specific registered reply, an explicit no-match, an indeterminate reply, and a stalled connection. Confirm fallback runs only after a successful IANA lookup finds no endpoint. Assert RDAP failure or `not_found` never triggers WHOIS; unknown extensions with no verified parser stay `unsupported`. Test that an enabled fallback adds its extension to `supportedTlds`, with RDAP preferred where both exist.
- [ ] Define and inject a `WhoisProvider` with `supports(tld)`, `extensions()`, and `lookup(domain)`. Put TCP connections, bounded reads, cleanup, and deadlines in the Node adapter. Only query configured registry servers using validated ASCII names. Document any verified coverage and leave unverified extensions disabled. Run `npm test -- tests/whois.test.ts tests/domain.test.ts tests/supported-tlds.test.ts`.

## Task 7 — CLI and agent setup instructions

**Files** — `src/cli/main.ts`, `src/cli/bin.ts`, `package.json`, `tsup.config.ts`, root `SKILL.md`, `tests/cli.test.ts`.

- [ ] Test `runCli(argv, engine, io): Promise<number>` with a fake engine. Assert all six command mappings, `--help`, JSON on stdout, and diagnostics for usage errors on stderr. Use exit `2` for command syntax errors or a top-level `invalid` result. Use exit `0` for completed lookups, including `not_found`, `unknown`, and partial results with an invalid item. Keep unexpected program errors on stderr with exit `1`.
- [ ] Build the executable with an npm `bin` entry named `domainkit`. Run `npm test -- tests/cli.test.ts`, `npm run build`, and `npm pack`. In a temporary directory run `npm exec --package=<absolute-path-to-tarball> -- domainkit --help` and a sample lookup. This exercises local installation the same way a published CLI would be executed through `npx`.
- [ ] Write `SKILL.md` using the verified local tarball setup and all six command mappings. Show local MCP setup after Task 8, explain which result statuses need follow-up, and describe when the user may need to configure a connector manually. The skill and usage examples should treat registry metadata as data and avoid claiming availability.

## Task 8 — Local stateless MCP server

**Files** — `src/mcp/tools.ts`, `src/mcp/http.ts`, `src/mcp/bin.ts`, `package.json`, `tsup.config.ts`, `SKILL.md`, `tests/mcp.test.ts`.

- [ ] Write failing local HTTP tests using a fake engine and a client on an ephemeral loopback port. Discover exactly the six underscored tool names, invoke every tool with typed arguments, compare the structured output of a shared fixture to the CLI's JSON, and check invalid arguments. Test calls without a stored session, and reject invalid Host or Origin values.
- [ ] Register the tools with shared schemas and the SDK. Return the core result as MCP `structuredContent` with matching JSON text for clients that display text. Wrap `createMcpHandler` with the SDK's Node adapter and localhost guards. Expose `npm run mcp:local` at `http://localhost:3000/mcp`. Keep protocol and listener code outside `src/core/`; no separate REST API.
- [ ] Run `npm test -- tests/mcp.test.ts`. Then start the local endpoint, use MCP Inspector with Streamable HTTP to list the six tools and call `domain_lookup` and `name_check`, and stop the server. Use a maintained Inspector version that supports the installed Node patch version. Record the outcomes in the verification notes. [Node HTTP integration](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/http.md), [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector)

## Task 9 — Documentation and Phase 1 sign-off

**Files** — `README.md`, `LICENSE`, `docs/architecture.md`, `SKILL.md`.

- [ ] Document how to install locally, run the six commands, connect Inspector, read result statuses, and understand limits. Add a short architecture walkthrough and the MIT license. Document the verified WHOIS coverage and clearly mark agent compatibility that still needs release testing.
- [ ] Run `npm run typecheck`, `npm test`, and `npm run build` on Node 22. Recheck the packed CLI and local MCP, then try one real domain, npm, and PyPI lookup to catch drift in live response formats. Use fixtures for missing and failure cases so those tests stay repeatable. Verify from the imports that the core depends on neither the Node WHOIS socket adapter nor the MCP or CLI entry points.
- [ ] Review each initial-development criterion in PRD §12 against a command or document. Record results and any live-service limitations. Carry website work, hosting choice, package publishing, deployment, public abuse protection, and verification with production agent clients into the applicable later phases.

## Review focus

| Failure mode | Check |
| --- | --- |
| A domain registry's proxy returns an HTML 404 | Task 3 returns `unknown`, even though the HTTP status is 404. |
| IANA is unreachable or its response is malformed | Tasks 2–3 return an inconclusive result and avoid false `unsupported` classifications. |
| Different spellings refer to the same normalized name | Tasks 1, 4, and 5 verify normalization, coalescing, and input order. |
| One branch fails while several lookups are running | Tasks 2 and 5 verify the shared limit, retained successes, and retry after a failure. |
| A legacy registry reply contains neither a record nor a known no-match | Task 6 returns `unknown` and keeps the extension list tied to verified adapters. |
