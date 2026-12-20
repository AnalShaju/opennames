<p align="center">
  <img src="website/public/mark.svg" width="72" height="72" alt="OpenNames logo">
</p>

<h1 align="center">OpenNames</h1>

<p align="center"><strong>Domain intelligence for every agent.</strong></p>

<p align="center">
  An open-source, read-only MCP server that lets AI agents check<br>
  domain registrations, npm packages and PyPI projects.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D22-339933" alt="Node.js 22 or newer">
  <img src="https://img.shields.io/badge/MCP-Streamable%20HTTP-555555" alt="MCP over Streamable HTTP">
</p>

> **Status:** there is no public hosted endpoint yet, and OpenNames is not published to npm. Run it from source, locally or on your own Cloudflare account.

## Contents

- [Why OpenNames](#why-opennames)
- [Features](#features)
- [How it works](#how-it-works)
- [Quick start](#quick-start)
- [Connect to AI tools](#connect-to-ai-tools)
- [Usage examples](#usage-examples)
- [Example responses](#example-responses)
- [Technology stack](#technology-stack)
- [Contributing](#contributing)
- [License](#license)

## Why OpenNames

Choosing a name for a project means checking several places: domain registries, npm and PyPI. An AI agent cannot answer this from its training data, because registrations change every day. Without a live lookup it can only guess.

OpenNames gives the agent one MCP connection that asks the registries and returns what they said, with source URLs and the time of the check. When a check fails, it says so instead of implying that a name is free.

**What it does not do:** a missing record does not mean you can register a domain or publish a package. Names can be reserved, premium or blocked. Confirm with a registrar or the package registry.

## Features

| Feature | MCP tool | What you get |
| --- | --- | --- |
| Domain lookup | `domain_lookup` | Status, registrar, creation and expiry dates, age and nameservers |
| Bulk domain lookup | `domain_bulk` | Up to 25 domains, or one name across up to 25 extensions |
| npm lookup | `npm_lookup` | Whether a package exists, latest version, description and repository |
| PyPI lookup | `pypi_lookup` | Whether a project exists, latest version, summary, Python requirement and links |
| Combined name check | `name_check` | Domains, npm and PyPI in one call (`com`, `net` and `org` by default) |
| Supported TLD discovery | `supported_tlds` | Extensions that can be looked up, and whether by RDAP or WHOIS |

Also built in:

- **Clear statuses.** A failed or ambiguous check is never reported as a missing record.
- **Caching.** Confirmed results are cached briefly and keep their original check time.
- **Limits.** Requests have timeouts, a single retry for temporary failures, bounded concurrency and rate limits.
- **No account or API key.** The server asks public registries directly.

## How it works

```text
AI agent or chat app
        │  MCP over Streamable HTTP (/mcp)
        ▼
OpenNames: six read-only tools
        │
        ▼
Shared lookup engine
        ├── IANA directory ──► registry RDAP servers
        ├── WHOIS fallback (limited, see below)
        ├── npm registry
        └── PyPI
```

1. The agent calls a tool.
2. OpenNames validates the name before contacting any registry.
3. For domains, it finds the registry's RDAP server in the IANA directory. It asks npm and PyPI directly.
4. It returns a structured result with a status, any details, source URLs and a check time.

WHOIS is used only for an extension with no RDAP server listed by IANA:

| Runtime | WHOIS fallback |
| --- | --- |
| Cloudflare Worker | `.io` |
| Node.js server | `.ie`, only when `WHOIS_IE=true` |

### Statuses

| Status | Meaning |
| --- | --- |
| `registered` | The domain has a registry record. |
| `exists` | The package is published. |
| `not_found` | No registration record found. This is not proof of availability. |
| `unsupported` | There is no lookup method for this extension. |
| `invalid` | The name was rejected and no registry was asked. |
| `rate_limited` | The check was deferred. Honor `retryAfterSeconds` when present. |
| `unknown` | The answer is uncertain, for example after a timeout or a malformed reply. |

More detail: [tool reference](docs/tools.mdx) and [architecture](docs/architecture.md).

## Quick start

You need [Git](https://git-scm.com/) and Node.js 22 or newer.

### Run locally

```sh
git clone https://github.com/AnalShaju/opennames.git
cd opennames
npm ci
npx wrangler dev
```

This runs the Cloudflare Worker on your machine. It needs no Cloudflare account and no environment variables. Lookups go to the live registries.

| URL | Purpose |
| --- | --- |
| `http://localhost:8787/mcp` | MCP endpoint |
| `http://localhost:8787/health` | Health check |

Check that it is running:

```sh
curl http://localhost:8787/health
```

```json
{"status":"ok","service":"opennames"}
```

### Deploy to Cloudflare Workers

```sh
npx wrangler login
npm run build:worker
npx wrangler deploy
```

`npm run build:worker` is a dry run that builds without deploying. After `npx wrangler deploy`, Wrangler prints your address. Your MCP endpoint is that address followed by `/mcp`:

```text
https://<worker-name>.<your-subdomain>.workers.dev/mcp
```

Before you deploy, review [wrangler.jsonc](wrangler.jsonc):

- `name` is the Worker name, currently `mcp`. Change it if you want a different address.
- `ratelimits` allows 60 requests per minute per client address and 600 in total. Cloudflare counts these per location, so they are approximate. Change `namespace_id` if your account already uses `1001` or `1002`.

The Worker needs no environment variables or secrets. See the [Cloudflare guide](docs/hosting.mdx) for Git-based deployment and platform limits.

### Self-host with Node.js

The Node.js server is an alternative for your own infrastructure. It serves plain HTTP and expects an HTTPS reverse proxy in front of it.

```sh
npm ci
npm run build
MCP_URL=https://mcp.example.com/mcp npm start
```

In PowerShell, set the variable first:

```powershell
$env:MCP_URL = "https://mcp.example.com/mcp"
npm start
```

Replace `mcp.example.com` with your own domain. The proxy must forward the original `Host` header. Requests for any other host are rejected, so you cannot test this server by opening `localhost` directly.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MCP_URL` | Yes | None | Public HTTPS address ending in `/mcp`, with no credentials, query or fragment |
| `HOST` | No | `127.0.0.1` | IP address to listen on |
| `PORT` | No | `3000` | Port to listen on |
| `TRUSTED_PROXY_IP` | No | Unset | Your proxy's IP address. When set, the server accepts only requests from it that carry `X-Real-IP` |
| `WHOIS_IE` | No | `false` | `true` enables `.ie` WHOIS lookups |

The server does not read `.env` files. Set variables in your shell or process manager.

## Connect to AI tools

The examples use the local address from [Run locally](#run-locally). For a deployed server, replace it with your HTTPS endpoint. Choose no authentication, and keep any servers you have already configured.

### Claude Code

```sh
claude mcp add --transport http opennames http://localhost:8787/mcp
```

Or add this to your project's `.mcp.json`:

```json
{
  "mcpServers": {
    "opennames": {
      "type": "http",
      "url": "http://localhost:8787/mcp"
    }
  }
}
```

### Cursor

Add this to `.cursor/mcp.json` in your project:

```json
{
  "mcpServers": {
    "opennames": {
      "url": "http://localhost:8787/mcp"
    }
  }
}
```

### Codex

Add this to your Codex `config.toml`:

```toml
[mcp_servers.opennames]
url = "http://localhost:8787/mcp"
```

### Gemini CLI

Add this to your Gemini `settings.json`:

```json
{
  "mcpServers": {
    "opennames": {
      "httpUrl": "http://localhost:8787/mcp"
    }
  }
}
```

### OpenClaw

Add this to your OpenClaw configuration:

```json
{
  "mcp": {
    "servers": {
      "opennames": {
        "url": "http://localhost:8787/mcp",
        "transport": "streamable-http",
        "enabled": true
      }
    }
  }
}
```

### Claude and ChatGPT

These connect to a public HTTPS endpoint, so a `localhost` address will not work. Deploy first, then:

- **Claude:** on the connectors page, choose **Add**, then **Add custom connector**, and enter your endpoint.
- **ChatGPT:** under **Plugins**, add a custom MCP server and enter your endpoint. Availability depends on your plan and workspace settings.

**Testing status:** the connection has been checked with Claude Code against a local server. The other configurations follow each client's documentation but have not been tested with OpenNames.

## Usage examples

After connecting, ask your agent in plain English.

| Goal | Ask | Tool and arguments |
| --- | --- | --- |
| Check a domain | "When does example.com expire?" | `domain_lookup` `{"domain":"example.com"}` |
| Check several domains | "Compare example.com and example.net." | `domain_bulk` `{"domains":["example.com","example.net"]}` |
| Check one name across extensions | "Check example on com and co.uk." | `domain_bulk` `{"name":"example","tlds":["com","co.uk"]}` |
| Check an npm name | "Look up @sindresorhus/is on npm." | `npm_lookup` `{"name":"@sindresorhus/is"}` |
| Check a PyPI name | "Which Python versions does typing-extensions need?" | `pypi_lookup` `{"name":"typing-extensions"}` |
| Check a brand or project name | "Check quillstack on domains, npm and PyPI." | `name_check` `{"name":"quillstack"}` |
| List extensions | "Can you check .io domains?" | `supported_tlds` `{}` |

Use a registrable domain such as `example.com`, without a scheme, path or subdomain. Only submit names you are comfortable sharing with the server operator and the registries.

You can also call the server directly. This example uses Bash syntax:

```sh
curl http://localhost:8787/mcp \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"domain_lookup","arguments":{"domain":"example.com"}}}'
```

## Example responses

These are real responses from a local server. Registry data and timestamps will differ when you run them. Each tool returns the result as MCP structured content and as matching JSON text.

### Registered domain

`domain_lookup` with `{"domain":"example.com"}`:

```json
{
  "input": "example.com",
  "normalizedName": "example.com",
  "lookupMethod": "rdap",
  "sourceUrls": [
    "https://data.iana.org/rdap/dns.json",
    "https://rdap.verisign.com/com/v1/domain/example.com"
  ],
  "checkedAt": "2026-12-19T16:43:40.457Z",
  "status": "registered",
  "data": {
    "lookupMethod": "rdap",
    "sourceUrl": "https://rdap.verisign.com/com/v1/domain/example.com",
    "createdAt": "1995-08-14T04:00:00.000Z",
    "expiresAt": "2027-08-13T04:00:00.000Z",
    "ageDays": 11450,
    "registrar": "RESERVED-Internet Assigned Numbers Authority",
    "nameservers": ["elliott.ns.cloudflare.com", "hera.ns.cloudflare.com"]
  }
}
```

A detail the registry does not report is `null`.

### Combined name check

`name_check` with `{"name":"zq7-readme-demo","tlds":["com"]}`:

```json
{
  "domains": [
    {
      "input": "zq7-readme-demo.com",
      "normalizedName": "zq7-readme-demo.com",
      "lookupMethod": "rdap",
      "sourceUrls": [
        "https://data.iana.org/rdap/dns.json",
        "https://rdap.verisign.com/com/v1/domain/zq7-readme-demo.com"
      ],
      "checkedAt": "2026-12-19T16:43:43.324Z",
      "status": "not_found",
      "data": null,
      "reason": "No registration record found; this does not confirm the domain can be registered"
    }
  ],
  "npm": {
    "input": "zq7-readme-demo",
    "normalizedName": "zq7-readme-demo",
    "checkedAt": "2026-12-19T16:43:43.066Z",
    "sourceUrls": ["https://registry.npmjs.org/zq7-readme-demo"],
    "status": "not_found",
    "data": null,
    "reason": "No registration record found; this does not confirm the name can be published"
  },
  "pypi": {
    "input": "zq7-readme-demo",
    "normalizedName": "zq7-readme-demo",
    "checkedAt": "2026-12-19T16:43:43.065Z",
    "sourceUrls": ["https://pypi.org/pypi/zq7-readme-demo/json"],
    "status": "not_found",
    "data": null,
    "reason": "No registration record found; this does not confirm the name can be published"
  }
}
```

### Rejected name

`domain_lookup` with `{"domain":"www.example.com"}`:

```json
{
  "input": "www.example.com",
  "normalizedName": null,
  "status": "invalid",
  "data": null,
  "sourceUrls": [],
  "checkedAt": "2026-12-19T16:43:43.651Z",
  "reason": "Enter a registrable domain, such as example.com"
}
```

## Technology stack

| Area | Tools |
| --- | --- |
| Language and runtime | TypeScript, Node.js 22+, Cloudflare Workers |
| MCP | Official MCP TypeScript SDK, stateless Streamable HTTP |
| Libraries | Zod (validation), tldts (domain parsing), p-limit (concurrency) |
| Build and deploy | tsup, Wrangler |
| Testing and linting | Vitest, Playwright, oxlint |
| Website | Next.js (static export), React, TypeScript, Tailwind CSS, shadcn/ui ([website/](website/)) |

## Contributing

Please read the [Contributing](CONTRIBUTING.md) guide before submitting changes.

Keep changes focused, add regression tests, update the related documentation and list the checks you ran in your pull request. Keep credentials and user queries out of the repository.

```sh
npm ci
npm ci --prefix website   # only needed for website changes
npm run lint
npm run typecheck
npm test
npm run build
npm run build:worker
```

| Command | What it does | Needs |
| --- | --- | --- |
| `npm test` | Unit tests with controlled registry responses | |
| `npm run test:worker` | Runs all six tools in the local Workers runtime | Live registry access |
| `npm run test:website` | Builds the website and tests it in a browser | Website dependencies, and Chrome or `BROWSER_CHANNEL` |
| `npm run typecheck:website` | Type-checks the website | Website dependencies |
| `npm run test:mcp` | Tests a deployed server | `MCP_URL` set to its HTTPS endpoint |
| `npm run dev` | Previews the website | Website dependencies |
| `npm run build:website` | Builds the website into `website/out/`. Set `MCP_URL` to show your endpoint on it | Website dependencies |

The main code is in `src/core/` (lookup engine), `src/mcp/` (tools and Node.js server) and `src/worker.ts` (Cloudflare entry point).

## License

[MIT](LICENSE)
