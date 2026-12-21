export const githubUrl = 'https://github.com/AnalShaju/opennames';

// The maker's X profile, credited in the footer.
export const authorUrl = 'https://x.com/analshaju_';

// Where the website is hosted. It makes the share preview address in the page head absolute.
export const websiteUrl = 'https://opennames.vercel.app';

// The documentation site (Mintlify). Its install page has the steps for each app.
export const docsUrl = 'https://open-names.mintlify.site';

// The public MCP endpoint shown and copied everywhere on the site.
// The Worker serves MCP only at /mcp (see src/worker.ts).
export const endpoint = 'https://mcp.opennames-dev.workers.dev/mcp';

export const setupPrompt = `Set up OpenNames MCP: ${endpoint}`;
