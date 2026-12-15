# DomainKit product requirements

Version 0.1.0 · MIT · Open source

## 1. Product and audience

**Domain intelligence for every agent.**

Give your AI agents access to real domain, npm and PyPI data with a single open-source toolkit.

DomainKit is a read-only remote Model Context Protocol (MCP) server. Founders, developers and other people using AI chat or coding agents can check a project name, research a domain or inspect a public package from a conversation. A result must say what the registry reported, when the check happened and where the information came from.

## 2. Onboarding

1. Copy the HTTPS endpoint from the website or a server operator.
2. Add DomainKit as a remote Streamable HTTP server in an MCP-capable application. The public release requires no DomainKit account or API key.
3. Enable the connection and discover the six tools.
4. Ask “Check example.com and show the sources.” The agent returns a status, public record details where available, and evidence.

Target clients are Claude, Claude Code, Codex, Cursor, ChatGPT, Gemini CLI, OpenCode and OpenClaw. List targets separately from verified integrations. Document plan, workspace, transport and network restrictions. Only claim compatibility after testing the named client against the deployed endpoint.

## 3. Tool contracts

| Tool | Required behavior |
| --- | --- |
| `domain_lookup` | Normalize a registrable domain, report status and include registrar, creation, expiry, age in days and nameservers when supplied or derivable. |
| `domain_bulk` | Accept 1–25 domains or one label with 1–25 extensions. Retain input order, individual errors and duplicate positions. |
| `npm_lookup` | Check public packages including scoped names. Return latest version, description and repository when present. |
| `pypi_lookup` | Normalize project names using Python packaging rules. Return version, summary, Python requirement and project links. |
| `name_check` | Check a name across domains, npm and PyPI in parallel. Default to com, net and org. Accept 1–25 custom extensions. |
| `supported_tlds` | List known extensions and their lookup methods. Expose directory failures even when some fallback coverage is known. |

Each tool returns matching structured content and JSON text. Individual lookups carry input, normalized name, status, data, source URLs and an ISO timestamp. Failed lookups explain the reason and include retry guidance where available. Omitted registry details stay unknown. Invalid tool shapes are rejected before registry access.

- `registered` and `exists` mean a domain or package record was confirmed.
- `not_found` requires registry evidence of a missing record. It never guarantees purchase or publishing eligibility.
- `invalid` means the value failed validation. `unsupported` means there is no supported lookup route.
- `rate_limited` and `unknown` preserve uncertainty. Network failures, ambiguous responses and timeouts must never imply availability.

## 4. Architecture and data sources

One HTTPS route at `/mcp` serves stateless Streamable HTTP requests through the official MCP SDK. Each process shares one TypeScript engine across calls. There is no persistent session store. Keep the engine independent of hosting and the website.

1. Validate input with Zod and domain rules with tldts. Reject URLs and subdomains where a registrable domain is required.
2. For domains, consult the [IANA directory](https://data.iana.org/rdap/dns.json) and query the relevant authoritative RDAP service. Only use a verified, enabled WHOIS adapter when a successful directory lookup has no RDAP route. A failed RDAP request must remain inconclusive.
3. Query [npm](https://registry.npmjs.org/) and [PyPI](https://pypi.org/) directly for packages. Treat descriptions and links as untrusted data.
4. Reuse the individual lookup paths for combined queries. Keep successful evidence when another provider fails.

Use Node.js 22+, native Fetch, p-limit and bounded in-memory caches. Isolate TCP access in the runtime adapter. Bundle with tsup and build the static website with Vite.

## 5. Reliability and public access

- Cache the IANA directory for one hour and conclusive registry answers for 60 seconds with up to 1,000 entries per lookup cache. Coalesce duplicate pending checks. Preserve the original check time.
- Limit upstream concurrency to five operations per engine. Apply a five-second deadline to active provider requests. Bound redirects and optional WHOIS replies.
- Enforce a 16 KiB request body ceiling, connection and request deadlines, 12 simultaneous requests and 128 connections per process. Limit traffic to 60 requests per client address and 600 total per minute per process. Signal backoff when saturated.
- Validate the public host and any supplied Origin. Restrict proxy trust to a configured peer that replaces the client address header. Apply aggregate quotas and flood protection at the edge. Keep the origin private.
- Avoid storing conversations, secrets or lookup histories. Registry queries disclose requested names to providers. Document these limits and any shared address quotas.

## 6. Website

Preserve the headline, description, existing design, mobile layout, motion preferences and animated examples. Show one centered MCP connection box with the endpoint, Copy and setup guide. Repeat the same endpoint in the final call to action. Mark the example clearly and disable copying when no endpoint is configured. Mark examples as illustrative. Explain client restrictions in the setup guide.

## 7. Delivery and acceptance

1. **Server readiness.** Type checks, lint, builds and deterministic tests must pass. Check the six tool schemas, structured responses, invalid input, provider errors, partial results, limits, cache expiry and proxy handling. Exercise the compiled service through HTTPS with an actual MCP client.
2. **Connection experience.** Verify both configured and preview builds, clipboard actions, mobile navigation, demo controls, reduced motion, all eight client labels and setup instructions. Publish accurate tool and operator documentation.
3. **Deployment.** Choose a managed Node host or container service with appropriate memory, egress and request duration. Configure DNS, TLS and a private upstream. Set the same `MCP_URL` for the server and website build. Verify any optional WHOIS coverage and provider terms before enabling it.
4. **Public release.** Verify discovery and all six tools through the public URL with live registries. Confirm throttling, backoff and overload behavior in a controlled environment. Test each advertised client with its actual access policy. Record version, date and result. A simulated proxy test cannot certify a public deployment.

## 8. Scope and development principles

Keep one shared engine and one remote MCP integration. Exclude name generation, AI models, additional APIs, accounts, payments, databases, dashboards, domain purchasing, pricing and registry submission.

Build in small, independently tested steps. Explain the role of each dependency, important decisions and failures in beginner-friendly language. Keep the code and guides under the MIT license.
