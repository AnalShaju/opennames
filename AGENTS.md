# AGENTS.md

OpenNames is a free, open-source, read-only MCP server that lets AI apps check domains, npm packages and PyPI projects, for anyone choosing a name.
## Tech stack
- TypeScript (strict, ES modules) on Node.js 22+ and Cloudflare Workers.
- Server: official MCP TypeScript SDK, Zod, tldts, p-limit. Built with tsup and Wrangler.
- Tests and lint: Vitest, `node --test`, Playwright (website), oxlint.
- Website: a separate package in `website/` (Next.js static export, React, Tailwind, shadcn/ui).
- Deployed on Cloudflare Workers: `https://mcp.opennames-dev.workers.dev/mcp`.
## Commands
Run from the repository root.
Install (second line: website):
```sh
npm ci
npm ci --prefix website
```
Dev (MCP server on port 8787; website on port 3000):
```sh
npx wrangler dev
npm run dev
```
Build (Node server, Worker dry run, website):
```sh
npm run build
npm run build:worker
npm run build:website
```
Test (unit; one file; local Worker with live registries; website in Google Chrome):
```sh
npm test
npm test -- tests/domain.test.ts
npm run test:worker
npm run test:website
```
Lint and type-check:
```sh
npm run lint
npm run typecheck
npm run typecheck:website
```
## Project structure
- `src/core/`: lookup engine (`index.ts`), input checks (`validation.ts`), result types (`types.ts`), caching.
- `src/core/providers/`: IANA, RDAP, WHOIS, npm and PyPI clients.
- `src/mcp/`: tool definitions (`tools.ts`) and the Node.js HTTP server.
- `src/runtime/`: WHOIS connections for Node.js and Workers.
- `src/worker.ts`: Cloudflare Worker entry point.
- `tests/`: server tests. `website/tests/`: browser tests.
- `website/`: landing page (see `website/README.md`). `docs/`: documentation site (`architecture.md` is not published).
## Writing docs
Pages live in `docs/`. Add new pages to `docs/docs.json`. Preview with the Mintlify CLI: `npm i -g mint`, then `mint dev` in `docs/` (Node.js 22.20+).
## MCP tools
All tools are registered in `src/mcp/tools.ts`, which both servers use. To add one:
1. Write the lookup in a new file under `src/core/providers/`. Add its types to `src/core/types.ts` and its input check to `src/core/validation.ts`.
2. Return it from `createEngine` in `src/core/index.ts`.
3. Call `server.registerTool` in `src/mcp/tools.ts`: a `snake_case` name, the shared `annotations`, a `z.strictObject` input, and `toolResult(...)`. The description must make sense on its own and say what each status means.
4. Add `tests/<name>.test.ts`. Update the tool lists in `tests/mcp.test.ts` (and its `fakeEngine`), `tests/worker.mjs` and `tests/transport.mjs`. Run `npm test` and `npm run test:worker`.
5. Update the tools table in `README.md` and `website/components/tool-grid.tsx`, add a section to `docs/tools.mdx`, and change every "six tools" mention.
## Code rules
- In `src/` and `tests/`, relative imports end in `.js`. In `website/`, use `@/` imports.
- Follow the existing style: `createX` factory functions, `camelCase` values, `PascalCase` types, `kebab-case` file names.
- Fetch from registries through `context.requestJson` (`src/core/http.ts`). Check replies with Zod and treat their text as untrusted.
- A failed lookup returns a result with a `status` and a `reason`. It does not throw.
- A result has `input`, `normalizedName`, `status`, `data`, `sourceUrls` and `checkedAt`. Unreported details are `null`.
- Log short JSON events with the error type. Never log the names being checked.
- Tests use a fake `fetch`, not live registries.
## Product rules
- Free and open source. No API key, account or login.
- Never show prices.
- Never invent a registry result, in code, docs or the website.
- Use the existing statuses: `registered` or `exists` (taken), `not_found`, `unsupported`, `rate_limited`, `invalid`, `unknown`.
- `not_found` means "no registration record found". In tool output and docs, never call that name available.
- A timeout or unclear reply is `unknown`, never `not_found`.
## Before finishing a task
- Run lint, type-check and tests. For server changes also run both server builds. For website changes run the website checks.
- Keep the change small and about one thing.
- Update `README.md` if tools or commands change.
## Don'ts
- Don't add paid APIs or tracking. The only analytics is Vercel Web Analytics on the website (`website/app/layout.tsx`). Never add analytics to `src/`.
- Don't commit secrets or `.env` files, or change unrelated files.
- Don't commit, push or deploy unless asked.
