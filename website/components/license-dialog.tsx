import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SiteDialog } from '@/components/site-dialog';

// Read at build time so the page always shows the repository's own license.
const license = readFileSync(join(process.cwd(), '..', 'LICENSE'), 'utf8').replace(/^MIT License\s*/, '');

export function LicenseText() {
  return <pre className="my-3.25 whitespace-pre-wrap rounded-lg bg-paper p-3 text-[13px] wrap-anywhere">{license}</pre>;
}

export function LicenseDialog({ trigger }: { trigger: React.ReactElement }) {
  return (
    <SiteDialog title="MIT License" trigger={trigger}>
      <LicenseText />
    </SiteDialog>
  );
}
