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
     ↘ .io WHOIS fallback
```

The website provides a setup prompt and a URL for the same remote server. The AI app sends requests directly to OpenNames. Website examples use fixed data and never perform a registry lookup.

`src/mcp/http.ts` enforces request and traffic limits. The official SDK creates a fresh MCP server for each request. `src/mcp/tools.ts` defines six input schemas and tool descriptions, and returns both structured content and matching JSON text. `src/core/reasons.ts` holds the shared wording for misses and failures. Requests need no stored conversation or session identifier.

The Cloudflare Worker starts in `src/worker.ts`. It uses the same tools and engine as the Node test adapter in `src/mcp/bin.ts`. It uses Cloudflare's Cache API for confirmed individual lookups, plus the core's short-lived in-memory cache. The Worker checks Origin, request size, subrequest budget, rate-limit bindings and local concurrency before handing a request to the SDK's Fetch handler.

## Follow a domain check

1. The agent calls `domain_lookup` with `EXAMPLE.COM.`. The validation module converts it to `example.com` and rejects invalid values before contacting a registry.
2. `src/core/providers/iana.ts` finds the registry server in the [IANA directory](https://data.iana.org/rdap/dns.json). Only server addresses are downloaded in this step. The directory is cached for one hour.
3. `src/core/providers/rdap.ts` asks that registry for the domain record. A confirmed registration yields `registered`. An HTTP 404 yields `not_found` only with an RDAP error body carrying `errorCode: 404`, or with no body, the `application/rdap+json` type and no redirect. Verisign (`.com`, `.net`) sends the bodiless form and drops the connection, which `src/core/http.ts` reads as an empty body. A timeout or ambiguous reply yields `unknown`.
4. `src/core/domain.ts` includes the source URLs, check time and any available registration fields. A registered domain's data includes `lookupMethod` and `sourceUrl`. The client can use these to explain its answer.

## Package and combined checks

The npm and PyPI providers query their public registries directly. Package descriptions and URLs are untrusted data. `src/core/composite.ts` combines lookups in input order. If one provider fails, the other results remain available.

Each engine keeps up to 1,000 conclusive results per lookup cache for 60 seconds. Duplicate in-flight lookups share work. The Worker also stores confirmed domains for 15 minutes, existing packages for 5 minutes and confirmed misses for 60 seconds in its regional Cache API. Cached results retain the original timestamp. A new runtime instance can start with empty in-memory caches.

The shared limiter allows five active upstream operations. Each active Fetch request has five seconds, including permitted redirects. A bulk request can take longer while operations wait for a slot.

## Optional WHOIS coverage

The Worker has a `.io` adapter for `whois.nic.io` on TCP port 43 through `cloudflare:sockets`. It runs only after IANA returns a valid directory without an applicable RDAP route. A failed directory or RDAP request never triggers it. The socket has a five-second deadline, caps replies at 64 KiB and closes after each lookup. The adapter accepts only an exact matching domain record or the registry's specific missing-record phrase. Ambiguous, incomplete and access-denied replies are `unknown`. A rate-limit reply from the registry is `rate_limited`. A per-isolate five-second interval also limits WHOIS traffic: a lookup inside it sends no query and returns `rate_limited` with `retryAfterSeconds`. The interval is not a worldwide quota.

The Node test runtime retains its opt-in `.ie` adapter. `.co` is configured as `whois.registry.co` but disabled because the [registry advises against automated WHOIS availability checks](https://support.registry.co/hc/en-gb/articles/35589792876445-How-to-Check-Domain-Availability-Before-Registering). Live `.io` port-43 access and reply formats still require verification after deployment.
