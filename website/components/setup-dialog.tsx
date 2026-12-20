import { SiteDialog } from '@/components/site-dialog';
import { endpoint, githubUrl } from '@/lib/site';

const heading = 'mt-4 mb-1.5 text-[1.17em] font-bold';
const text = 'text-body';

export function SetupGuide() {
  return (
    <>
      <p className={text}>Paste the Setup Prompt into your coding agent, or follow these steps to connect manually.</p>
      <h3 className={heading}>1. Find your app’s MCP settings</h3>
      <p className={text}>Open the MCP or connector settings in your app. Name the connection <code>opennames</code> and choose Streamable HTTP.</p>
      <h3 className={heading}>2. Enter the server URL</h3>
      <pre className="my-3.25 whitespace-pre-wrap rounded-lg bg-paper p-3 text-[13px] wrap-anywhere">{endpoint}</pre>
      <p className={text}>Choose no authentication and save. Your app or workspace may restrict custom connections.</p>
      <h3 className={heading}>3. Try a lookup</h3>
      <p className={text}>Enable OpenNames in a chat and ask “Use OpenNames to check example.com and show the sources.”</p>
      <p className={text}>A missing record doesn’t guarantee you can register a name. An <code>unknown</code> result means the registry check was inconclusive.</p>
      <a className="control mt-4 text-blue" href={`${githubUrl}/blob/main/docs/setup.mdx`}>Setup instructions for each app ↗</a>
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
