# OpenNames remote MCP implementation plan

**Goal** — Give agents and chat applications one hosted, read-only connection for six registry tools.

**Architecture** — The verified Node transport serves /mcp behind a TLS proxy. Cloudflare Workers is the planned production host. A stateless SDK handler creates tools per request and reuses one engine per process. The website displays the operator's configured HTTPS URL.

**Tech stack** — Node 22+, TypeScript, MCP SDK, Zod, Vite, Vitest and Playwright.

**Scope** — One remote connection, as described in the [architecture guide](../../architecture.md).

## Global constraints

Keep the MIT license, development tools, visual design, hero copy, animation, npm registry queries, all six response contracts and existing core behavior. No user accounts, credentials, public deployment or unrelated features. Protect uncommitted work on a dedicated branch.

## Review focus

- A missing public URL must never look like a running service.
- A proxy may receive fabricated forwarding headers. Only trust explicitly configured infrastructure.
- Large chunked requests, abandoned connections and simultaneous batches must remain bounded.
- A registry timeout must stay inconclusive.
- An example connection must not be mistaken for a tested integration.

## Task 1 — One server build

- [x] Inventory package metadata, entry points, tests, development tools and documentation. Replace superseded distribution files and tests while preserving development tooling.
- [x] Change package.json, package-lock.json and tsup.config.ts to build only dist/mcp.js. Keep the private project manifest and npm tooling. Verify with npm run build and inspect dist.

## Task 2 — Protect the transport

- [x] In tests/mcp.test.ts cover exact host and origin, path, body size, shared quotas, saturation and all six structured responses. Run the focused suite before and after implementation.
- [x] In src/mcp/config.ts, http.ts and the server entry validate MCP_URL, route a single /mcp endpoint, reject untrusted origins, bound request size and concurrency, and return backoff headers. Preserve optional WHOIS and the shared engine. Verify using npm run typecheck and npm test.
- [x] Exercise the compiled service with a real SDK client and a TLS proxy. Separate hosted verification from a staging simulation.

## Task 3 — Connection experience

- [x] In tests/website.mjs check the unconfigured preview, configured URL, both copy actions, documentation, target client labels and responsive layout. Preserve demo tests.
- [x] Update website/index.html, main.js, style.css and Vite configuration. Display the same validated URL in both places, show connection instructions and keep unverified clients explicitly labeled.
- [x] Run npm run test:website and npm run build:website. Inspect desktop and phone layouts.

## Task 4 — Documentation and verification

- [x] Update PRD.md, README.md, docs/architecture.md and the documentation site. Cover setup by client, examples, hosting, limits, safety, contributions and release checks.
- [x] Scan source, docs and build output for obsolete references. Run lint, type checking, tests, both builds and the six-tool smoke test.
- [x] Record the results, remaining configuration, client access requirements and external verification gaps.

## Verification record

- Lint, type checking, the server build and the static website build passed. The distribution folder contains only `mcp.js`. The production dependency audit returned no known vulnerabilities.
- 206 deterministic tests and nine Chrome tests passed. Setup Prompt and MCP URL share one deployment setting. Changing tabs during a clipboard operation leaves the new tab’s copy label accurate. The desktop and mobile previews retain the hero and interactive session. All four documentation pages compiled and the README links and JSON examples passed validation.
- The official SDK client discovered and called all six tools against the compiled service behind a temporary HTTPS proxy using live registries. This verifies the transport in isolation.
- Review identified that legacy message batches, disconnected clients and unnecessary change subscriptions could bypass or occupy request slots. Regression tests now cover single-message enforcement, reserving capacity through completion and a fixed tool list. The independent review stopped at a usage limit before its verdict. The author completed the checks.
- Public release remains pending. Complete the [Cloudflare Workers deployment plan](../../hosting.mdx), confirm the HTTPS endpoint and build the website with the same `MCP_URL`. Repeat the smoke test after deployment and verify each target client with the required account and workspace permissions.
