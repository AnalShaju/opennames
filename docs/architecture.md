---
title: Architecture
description: Follow a call from an AI app through the shared engine to a public registry.
---

## One connection, one engine

```text
AI app → HTTPS /mcp → TLS proxy → Streamable HTTP handler
                                           ↓
                                  Shared lookup engine
                                   ↙        ↓       ↘
                             IANA + RDAP   npm     PyPI
```

The website shows connection details and illustrative answers. Your AI app sends tool requests directly to the service. A reverse proxy handles HTTPS, forwards requests to a private Node.js process and controls traffic at the network edge.

## Walk through a domain check

1. `src/mcp/config.ts` validates the endpoint. `src/mcp/http.ts` checks host, origin, client address, request size and traffic limits. The official MCP SDK handles the protocol.
2. `src/mcp/tools.ts` registers six tools. A request gets a fresh MCP server with no saved conversation or session. The process reuses the engine created by `src/mcp/bin.ts`.
3. `src/core/validation.ts` turns `EXAMPLE.COM.` into `example.com`. Invalid domains return early.
4. `src/core/providers/iana.ts` reads the [IANA directory](https://data.iana.org/rdap/dns.json) of registry server addresses. It caches this directory for one hour. Individual domain records come from the registry.
5. `src/core/providers/rdap.ts` checks the authoritative registration data. A confirmed record gives `registered`. A registry-confirmed miss gives `not_found`. An ambiguous error page or timeout gives `unknown`.
6. `src/core/domain.ts` attaches sources and timestamps. The SDK returns matching structured content and JSON text to the app.

## Other providers and sharing

The npm and PyPI adapters contact their public registries directly. `src/core/composite.ts` combines individual results while preserving input order and partial successes. Provider text and URLs are untrusted data.

Each of the three lookup caches holds up to 1,000 conclusive answers for 60 seconds. Duplicate in-flight requests share work. Cached answers keep their original timestamp. No persistent database is needed. Restarting a process clears its cache and counters.

`src/core/http.ts` uses p-limit to allow five active upstream operations per engine. A Fetch request has five seconds after leaving the queue, including any permitted redirects. A bulk call can take longer because it may need several groups of requests.

## Optional WHOIS coverage

With `WHOIS_IE=true` the runtime can check .ie through `whois.weare.ie` on TCP port 43. The adapter runs only when a successful IANA lookup finds no RDAP route. Directory failures and RDAP errors never trigger this fallback. The Node socket adapter in `src/runtime` caps replies at 64 KiB and discards incomplete responses. Review the [.IE WHOIS policy](https://www.weare.ie/whois-policy/) and host egress rules before enabling it.
