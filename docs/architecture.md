---
title: Architecture
description: Follow a remote MCP request from an AI app to a registry and back.
---

## One endpoint, six tools

```text
AI agent or chat app
        ↓ HTTPS /mcp
Stateless Streamable HTTP handler
        ↓
Six read-only MCP tools
        ↓
Shared TypeScript engine
   ↙           ↓          ↘
IANA + RDAP   npm        PyPI
```

The website provides a setup prompt and a URL for the same remote server. The AI app sends requests directly to OpenNames. Website examples use fixed data and never perform a registry lookup.

`src/mcp/http.ts` enforces request and traffic limits. The official SDK creates a fresh MCP server for each request. `src/mcp/tools.ts` defines six input schemas and returns both structured content and matching JSON text. Requests need no stored conversation or session identifier.

The Cloudflare Worker starts in `src/worker.ts`. It uses the same tools and engine as the Node test adapter in `src/mcp/bin.ts`. Each Worker isolate shares short-lived caches. The Worker checks Origin, request size, subrequest budget, rate-limit bindings and local concurrency before handing a request to the SDK's Fetch handler.

## Follow a domain check

1. The agent calls `domain_lookup` with `EXAMPLE.COM.`. The validation module converts it to `example.com` and rejects invalid values before contacting a registry.
2. `src/core/providers/iana.ts` finds the registry server in the [IANA directory](https://data.iana.org/rdap/dns.json). Only server addresses are downloaded in this step. The directory is cached for one hour.
3. `src/core/providers/rdap.ts` asks that registry for the domain record. A confirmed registration yields `registered`. A registry-confirmed miss yields `not_found`. A timeout or ambiguous reply yields `unknown`.
4. `src/core/domain.ts` includes the source URLs, check time and any available registration fields. The client can use these to explain its answer.

## Package and combined checks

The npm and PyPI providers query their public registries directly. Package descriptions and URLs are untrusted data. `src/core/composite.ts` combines lookups in input order. If one provider fails, the other results remain available.

Each engine keeps up to 1,000 conclusive results per lookup cache for 60 seconds. Duplicate in-flight lookups share work. Cached results retain the original timestamp. A new runtime instance can start with empty caches.

The shared limiter allows five active upstream operations. Each active Fetch request has five seconds, including permitted redirects. A bulk request can take longer while operations wait for a slot.

## Optional WHOIS coverage

The existing Node runtime has an opt-in .ie adapter for `whois.weare.ie` on TCP port 43. It runs only after IANA returns a valid directory without an applicable RDAP route. A failed directory or RDAP request never triggers it. The adapter caps replies at 64 KiB and discards incomplete responses.

WHOIS coverage on the planned Worker remains unverified. Review the [.IE WHOIS policy](https://www.weare.ie/whois-policy/) and test outbound access before enabling it.
