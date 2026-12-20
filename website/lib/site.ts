export const githubUrl = 'https://github.com/AnalShaju/opennames';

// Inlined at build time from MCP_URL (see next.config.ts). Empty until a server is deployed.
export const endpoint = process.env.MCP_URL ?? '';
export const endpointLabel = endpoint || 'Public MCP URL pending';

export const setupPrompt = `Configure OpenNames as "opennames" using remote MCP over Streamable HTTP (${endpointLabel}) with no authentication. Preserve existing MCP settings. Reuse a matching entry and ask before changing a different URL. Verify by listing all six tools and calling domain_lookup for example.com. Report the result or any error.`;
