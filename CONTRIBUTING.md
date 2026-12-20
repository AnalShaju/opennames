# Contributing to OpenNames

Thanks for helping. OpenNames gives AI agents accurate, read-only answers about domain registrations, npm packages and PyPI projects. Contributions should keep it that way: accurate, simple and honest about what a lookup could not determine.

## What you can contribute

- Bug fixes
- New registry or TLD support
- MCP tool improvements
- Documentation improvements
- Tests and performance improvements

For TLD support, note that extensions with an RDAP server are already discovered through IANA and need no code. WHOIS support is only for extensions without one. Check that the registry permits automated queries before adding it.

## Set up your copy

You need [Git](https://git-scm.com/) and Node.js 22 or newer.

1. Fork [AnalShaju/opennames](https://github.com/AnalShaju/opennames) on GitHub.
2. Clone your fork and add the original repository as `upstream`. Replace `<your-username>` with your GitHub username.

```sh
git clone https://github.com/<your-username>/opennames.git
cd opennames
git remote add upstream https://github.com/AnalShaju/opennames.git
```

3. Install dependencies. The website is a separate package, so install it too if you plan to change it.

```sh
npm ci
npm ci --prefix website
```

4. Create a branch for your change.

```sh
git switch -c my-change
```

To try your change in an MCP client, run the Cloudflare Worker locally. The endpoint is `http://localhost:8787/mcp`.

```sh
npx wrangler dev
```

## Check your change

Run these before opening a pull request.

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run build:worker
```

`npm run build` builds the Node.js server. `npm run build:worker` is a dry run that builds the Worker without deploying it.

To run a single test file:

```sh
npm test -- tests/domain.test.ts
```

Some checks are only needed for certain changes.

| Command | Use it when you change | Needs |
| --- | --- | --- |
| `npm run test:worker` | The Worker, lookups or tools | Live registry access |
| `npm run typecheck:website` | The website | Website dependencies |
| `npm run test:website` | The website | Website dependencies, and Chrome or `BROWSER_CHANNEL` |
| `npm run build:website` | The website | Website dependencies |
| `npm run test:mcp` | A server you have deployed | `MCP_URL` set to its HTTPS endpoint ending in `/mcp` |

`npm run dev` previews the website while you work on it.

## Project layout

| Path | Contents |
| --- | --- |
| `src/core/` | Lookup engine, validation and caching |
| `src/core/providers/` | IANA, RDAP, WHOIS, npm and PyPI |
| `src/mcp/` | MCP tools and the Node.js server |
| `src/runtime/` | WHOIS connections for Node.js and Workers |
| `src/worker.ts` | Cloudflare Worker entry point |
| `tests/` | Tests |
| `docs/` | Documentation |
| `website/` | Landing page, a separate package ([guide](website/README.md)) |

## Code guidelines

**TypeScript**

- The project uses strict mode and ES modules. Write relative imports with a `.js` extension, as the existing files do. The website is the exception: it follows Next.js conventions and imports with `@/` paths.
- Validate data from registries before using it. The providers use Zod.
- Follow the style of the surrounding code.

**Accurate results**

- Report `not_found` only when a registry clearly confirms there is no record. Timeouts and unclear replies are `unknown`.
- Never describe a missing record as proof that a name is available.
- Treat text from registries as untrusted data.

**Tests**

- Add or update tests for any change in behaviour.
- Use controlled responses, not live registries. Most tests pass a fake `fetch` to `createEngine`.

**Scope**

- Keep each change focused on one thing.
- Avoid new dependencies unless they are clearly needed, and explain why in your pull request.
- Update the related documentation.
- Keep credentials and user queries out of the repository.

## Submit a pull request

1. Commit your change and push your branch to your fork.

```sh
git add <files>
git commit -m "Describe your change"
git push -u origin my-change
```

2. Open a pull request against the `main` branch of `AnalShaju/opennames`.
3. Describe what changed, why, and which checks you ran.

For more background, see the [architecture guide](docs/architecture.md) and [tool reference](docs/tools.mdx).

## License

The project is released under the [MIT license](LICENSE).
