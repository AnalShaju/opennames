import { SiteDialog } from '@/components/site-dialog';
import { endpoint, endpointLabel, githubUrl } from '@/lib/site';

const heading = 'mt-4 mb-1.5 text-[1.17em] font-bold';
const text = 'text-body';

export function SetupGuide() {
  return (
    <>
      {!endpoint && <p className={text}>The public endpoint is not live yet. Copy will be available when the server URL is configured.</p>}
      <p className={text}>Paste the Setup Prompt into your coding agent, or follow these steps to connect manually.</p>
      <h3 className={heading}>1. Find your app’s MCP settings</h3>
      <ul data-testid="client-guide" className="mt-2.5 mb-4 grid gap-2 text-body wrap-anywhere [&_strong]:font-medium [&_strong]:text-ink">
        <li><strong>Claude</strong> · Settings → Connectors → Add custom connector</li>
        <li><strong>Claude Code</strong> · Set the server type to <code>http</code> in <code>.mcp.json</code>.</li>
        <li><strong>Codex</strong> · Add a Streamable HTTP server in MCP settings.</li>
        <li><strong>Cursor</strong> · Add a URL server in MCP settings.</li>
        <li><strong>ChatGPT</strong> · Look for custom MCP servers in Plugins or your workspace’s app settings.</li>
        <li><strong>Gemini CLI</strong> · Use <code>httpUrl</code> in <code>settings.json</code>.</li>
        <li><strong>OpenCode</strong> · Choose <code>remote</code> in <code>opencode.json</code>.</li>
        <li><strong>OpenClaw</strong> · Set <code>streamable-http</code> under <code>mcp.servers</code>.</li>
      </ul>
      <p className={text}>Open the MCP or connector settings in your app. Name the connection <code>opennames</code> and choose Streamable HTTP.</p>
      <h3 className={heading}>2. Enter the server URL</h3>
      <pre className="my-3.25 whitespace-pre-wrap rounded-lg bg-paper p-3 text-[13px] wrap-anywhere">{endpointLabel}</pre>
      <p className={text}>Choose no authentication and save. Your app or workspace may restrict custom connections.</p>
      <h3 className={heading}>3. Try a lookup</h3>
      <p className={text}>Enable OpenNames in a chat and ask “Use OpenNames to check example.com and show the sources.”</p>
      <p className={text}>A missing record doesn’t guarantee you can register a name. An <code>unknown</code> result means the registry check was inconclusive.</p>
      <a className="control mt-4 text-blue" href={`${githubUrl}/blob/main/docs/setup.mdx`}>Full instructions and access requirements ↗</a>
    </>
  );
}

export function SetupDialog({ trigger }: { trigger: React.ReactElement }) {
  return (
    <SiteDialog title="MCP setup" trigger={trigger}>
      <SetupGuide />
    </SiteDialog>
  );
}
