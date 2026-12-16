# OpenNames

**Domain intelligence for every agent.**

OpenNames is an open-source, read-only remote MCP server. AI agents and chat applications can check domain registrations, npm packages and PyPI projects through one stateless Streamable HTTP endpoint at `/mcp`. You don’t need an OpenNames account, API key or installation.

**Public endpoint pending.** The MCP backend is ready for a Cloudflare Workers Free deployment. The website keeps copying disabled until an operator supplies a verified HTTPS endpoint.

## Connect your app

Once the endpoint is available, choose either tab on the website.

- **Setup Prompt** is selected by default. Paste it into your coding agent. It asks the agent to keep existing MCP settings, reuse a matching server, ask before changing a conflicting entry and verify the connection.
- **MCP URL** copies the same server address for manual setup. Add a remote server named `opennames`, select Streamable HTTP, choose no authentication and paste the address.

Confirm that your app can see six tools. Ask “Use OpenNames to check example.com and show the sources and check time.” Look for a `domain_lookup` call in the conversation. See [setup by app](docs/setup.mdx) for client settings and access restrictions. Client verification is pending.

## Tools

| Tool | Try asking |
| --- | --- |
| `domain_lookup` | When does example.com expire? |
| `domain_bulk` | Compare example.com and example.net. |
| `npm_lookup` | What is the latest version of @sindresorhus/is? |
| `pypi_lookup` | Which Python versions does typing-extensions require? |
| `name_check` | Check quillstack across com, org, npm and PyPI. |
| `supported_tlds` | Which extensions can you check? |

Every lookup includes evidence about the check. A missing record cannot guarantee that a name is available. A timeout or failed lookup leaves the answer uncertain. Only submit names you are comfortable sharing with the operator and registries.

Read the [tool reference](docs/tools.mdx) for arguments, sample responses and errors.

## Architecture and hosting

The six tools share [one registry engine](docs/architecture.md). It validates inputs, discovers RDAP servers through IANA, queries public registries and caches short-lived results. The website provides connection instructions and illustrative examples.

The Worker entry point is `src/worker.ts`. [Cloudflare deployment instructions](docs/hosting.mdx) cover automatic GitHub deployment, traffic limits and release checks. The Node server remains available for regression tests.

## Contribute

Use Node.js 22 or newer and Chrome. Run these checks from the repository root.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:website
npm run build:website
```

`npm run dev` previews the website. Set `BROWSER_CHANNEL` to use another installed Playwright Chromium channel. The automated tests use controlled registry responses. To verify an actual HTTPS service, set `MCP_URL` in the test environment and run `npm run test:mcp`. This opt-in test queries live registries.

Keep changes focused, include regression tests and update the relevant guide. Describe the checks you ran in your pull request. Keep credentials and user queries out of the repository.

[Documentation configuration](docs/docs.json) · [MIT license](LICENSE)
