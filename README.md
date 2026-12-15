# DomainKit

**Domain intelligence for every agent.**

DomainKit gives AI chats and coding agents one read-only remote MCP connection for domain registrations and public npm and PyPI records. No DomainKit account or API key is required.

**Public endpoint pending.** The preview shows an example address with Copy disabled. Use a real HTTPS endpoint from a server operator. The eight apps in the [setup guide](docs/setup.mdx) are verification targets.

## Connect

1. Copy the operator’s HTTPS URL ending in `/mcp`.
2. Add a remote server named DomainKit in your app. Choose Streamable HTTP and no authentication.
3. Enable it and ask “Use DomainKit to check example.com and show the source URLs and time.”

Only send names you are comfortable sharing with the operator and registries. A missing record never guarantees that you can register a name. If a lookup fails, treat the answer as inconclusive.

## What can I ask?

| Tool | Example question |
| --- | --- |
| `domain_lookup` | When was example.com registered? |
| `domain_bulk` | Compare example.com and example.net. |
| `npm_lookup` | What is the latest version of @sindresorhus/is? |
| `pypi_lookup` | Which Python versions does typing-extensions require? |
| `name_check` | Check quillstack across com, org, npm and PyPI. |
| `supported_tlds` | Which extensions can you check? |

See [tool inputs, sample responses and errors](docs/tools.mdx). All six tools use [one shared engine](docs/architecture.md). The server keeps short-lived results in memory and sends each client matching JSON text and structured data.

## Operate a server

Follow the [hosting and deployment guide](docs/hosting.mdx). The server requires `MCP_URL` and a TLS reverse proxy. Build the website with the same environment variable. A website build alone cannot start the MCP service.

## Contribute

Use Node.js 22 or newer and a current Chrome browser. From the project root run the following checks.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:website
npm run build:website
```

`npm run dev` previews the website. Set `BROWSER_CHANNEL` to select another installed Playwright Chromium channel. With a real HTTPS deployment set in `MCP_URL`, `npm run test:mcp` checks all six tools using live public data. The ordinary test suite uses controlled registry responses.

Keep changes focused. Include a failing test for a bug, preserve the lookup contracts and update the relevant guide. Describe how you tested your pull request. Never commit private keys or real user queries.

[Product requirements](PRD.md) · [Mintlify configuration](docs/docs.json) · [MIT license](LICENSE)
