# DomainKit — Final PRD

**Version:** 0.1.0 | **License:** MIT | **Development target:** 1–2 days | **Free & Open Source**

## 1. Product Overview

DomainKit is a lightweight, open-source infrastructure tool that gives AI agents real-time access to domain registration and software package registry data through a single integration.

**Tagline:** Domain intelligence for every agent.

**Target users:** Startup founders, indie hackers, developers and AI agent users.

## 2. Core Features

- **Domain lookup:** Registration status, registrar, creation date, expiration date, domain age and nameservers.
- **Bulk lookup:** Check multiple domains simultaneously.
- **Multi-TLD lookup:** Research a name across multiple domain extensions.
- **WHOIS fallback:** Support selected extensions without discoverable RDAP endpoints, if verified and feasible.
- **npm lookup:** Package existence, version, description and repository.
- **PyPI lookup:** Python package existence, version and metadata.
- **Unified name check:** Research domains, npm and PyPI simultaneously.
- **Supported TLDs:** Discover supported domain extensions.

## 3. Integration Methods

All three integrations must use a single shared core engine.

| Integration | Purpose |
|---|---|
| Agent Skill | Simple copy-prompt setup for compatible AI agents |
| CLI via npx | Execute lookups directly from the terminal |
| Remote MCP | Structured tool calling for compatible AI chats and coding agents |

**Target compatibility:** Claude Code, Codex, Cursor, Claude Chat and ChatGPT.

## 4. System Architecture

AI Agent → Skill / CLI / MCP → Core Engine → Public Data Sources → Structured JSON → AI Agent.

**Domain lookup workflow:**

1. Extract the domain extension.
2. Discover the appropriate RDAP server using IANA.
3. Query the authoritative RDAP server.
4. Attempt a supported WHOIS fallback if no RDAP endpoint is discoverable.
5. Normalize and return the results.

npm and PyPI are queried directly through their public APIs.

**Data sources:**

- IANA: https://data.iana.org/rdap/dns.json
- RDAP: Authoritative registry endpoints
- WHOIS: Registry-specific servers
- npm: https://registry.npmjs.org/
- PyPI: https://pypi.org/pypi/

## 5. Tools

| Tool | Function |
|---|---|
| `domain_lookup` | Single domain lookup |
| `domain_bulk` | Multiple domain lookups |
| `npm_lookup` | JavaScript package lookup |
| `pypi_lookup` | Python package lookup |
| `name_check` | Combined namespace research |
| `supported_tlds` | List supported extensions |

Expose these six functions through Remote MCP and equivalent CLI commands.

## 6. Technology Stack

| Component | Technology |
|---|---|
| Core engine | TypeScript, Node.js 22+ |
| HTTP requests | Native Fetch |
| Validation | Zod, tldts |
| Concurrency | p-limit |
| Caching | In-memory Map |
| CLI distribution | npm, npx |
| Agent Skill | SKILL.md |
| Remote MCP | Official MCP TypeScript SDK |
| MCP transport | Stateless Streamable HTTP |
| Bundling | tsup |
| Testing | Vitest, MCP Inspector |
| Hosting adapter | Decide later |
| Remote deployment | Decide later |
| Open source | GitHub, MIT |

Keep the core engine independent of hosting providers and frontend frameworks. Isolate runtime-specific features, including WHOIS connections, to maintain portability.

## 7. Integration Requirements

**Agent Skill:** Create a SKILL.md containing instructions for installing and using DomainKit.

Future setup prompt:

`set up https://YOUR_DOMAIN/SKILL.md`

**CLI:** Create an executable npm package supporting all six lookup functions.

`npx YOUR_PACKAGE_NAME --help`

**Remote MCP:** Implement an MCP server using Streamable HTTP and test it locally before deployment.

Local development endpoint:

`http://localhost:3000/mcp`

Future production endpoint:

`https://YOUR_DOMAIN/mcp`

Coding agents may configure integrations through the Skill with appropriate permissions. Web chat applications may require manual connector setup.

## 8. Reliability Requirements

- Input validation and normalization.
- Request timeouts and short-lived caching.
- Controlled concurrency and batch limits.
- Rate-limit handling.
- Structured JSON responses.
- Source URLs and lookup timestamps.
- Partial results when individual requests fail.
- Treat external metadata as untrusted data.
- Implement remote abuse protection before public deployment.

**Result statuses:** `registered`, `exists`, `not_found`, `unsupported`, `rate_limited`, `invalid`, `unknown`.

Never interpret a failed lookup as availability. Missing records do not guarantee domain purchase or package publishing eligibility.

## 9. Development Plan

### Phase 1 — Core Infrastructure

- Initialize the TypeScript project.
- Implement IANA, RDAP, npm and PyPI providers.
- Implement all six lookup functions.
- Add validation, caching, concurrency and error handling.
- Implement optional WHOIS fallback.
- Build the CLI and Agent Skill.
- Implement the Streamable HTTP MCP server.
- Test all components locally.
- Complete the README and technical documentation.

Do not deploy the MCP server or introduce hosting-specific dependencies during this phase.

### Phase 2 — Website

Build the website separately after completing the core infrastructure. Website design and frontend implementation are not part of this PRD.

### Phase 3 — Deployment & Release

After completing the website:

- Evaluate Cloudflare Workers, Vercel and other suitable hosting providers.
- Select hosting based on simplicity, cost, runtime compatibility, usage limits and MCP support.
- Implement the necessary hosting adapter.
- Deploy the Remote MCP server.
- Publish the public SKILL.md.
- Publish the npm package.
- Test production integrations with supported AI agents and chat applications.
- Connect the integrations to the website.

## 10. Learning Requirements

The developer is a beginner using AI-assisted development.

- Explain each technology and dependency before implementation.
- Explain the purpose and workflow of each component.
- Build incrementally rather than generating the entire project at once.
- Test each component independently.
- Explain errors, architectural decisions and solutions in simple terms.
- Avoid unnecessary complexity and dependencies.

## 11. Out of Scope

- Website and frontend implementation
- Hosting-specific configuration during initial development
- AI name generation
- AI models
- Authentication and accounts
- Database
- Payments
- Dashboard
- Separate REST API
- Local stdio MCP integration
- Domain purchasing
- Registrar pricing
- Official MCP Registry submission

## 12. Acceptance Criteria

**Initial development:**

- All six lookup functions work.
- CLI executes successfully in a local environment.
- Agent Skill contains functional setup instructions.
- Streamable HTTP MCP server works locally.
- Core tests pass.
- Failed requests never produce false availability results.
- Core engine remains hosting-independent.
- README and MIT license are complete.

**Final release:**

- npm package is published.
- Remote MCP is deployed and tested.
- Public Skill instructions are accessible.
- Advertised agent compatibility is verified.
- Remote usage limits and abuse protection are configured.

**Constraints:** DomainKit is a working name. Final naming, hosting provider, runtime compatibility and WHOIS coverage must be verified before release.

**Final product definition:** One shared intelligence engine with three integration methods — Agent Skill, npx CLI and Remote MCP.