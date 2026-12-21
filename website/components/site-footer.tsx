import { LicenseDialog } from '@/components/license-dialog';
import { authorUrl, docsUrl, githubUrl } from '@/lib/site';

const shareUrl = `https://x.com/intent/tweet?url=${encodeURIComponent(githubUrl)}`;

const column = 'flex flex-col items-start gap-2.75 leading-4 text-body';
const heading = 'text-[13px] font-normal text-[#777771]';
const link = 'control hover:text-ink';
const button = `${link} tracking-normal`;

export function SiteFooter() {
  return (
    <footer className="border-t border-line px-(--gutter) pt-12">
      <div className="flex gap-14 leading-5.25 text-muted-foreground upto-960:gap-8 upto-800:grid upto-800:grid-cols-[repeat(3,auto)] upto-800:justify-between upto-800:gap-x-3 upto-800:gap-y-7 upto-690:text-[13px] upto-500:text-[12px] upto-500:tracking-[-.02em]">
        <div className="mr-auto max-w-70 upto-800:col-span-full">
          <a data-testid="brand" className="control gap-2.5 text-[16px] font-semibold tracking-[-.02em] text-ink" href="#top">OpenNames</a>
          <p className="mt-2.5 leading-5.5">Domain and package lookups for AI agents and chat apps.</p>
          <p className="mt-2.5 leading-5.5">
            Built by <a className="font-medium text-ink hover:text-blue" href={authorUrl} target="_blank" rel="noopener noreferrer">@analshaju_</a>
          </p>
        </div>
        <nav className={column} aria-label="Product">
          <h3 className={heading}>Product</h3>
          <a className={link} href="#how">How it works</a>
          <a className={link} href="#tools">Tools</a>
          <a className={link} href={docsUrl} target="_blank" rel="noopener noreferrer">Docs</a>
        </nav>
        <nav className={column} aria-label="Connect">
          <h3 className={heading}>Connect</h3>
          <a className={link} href="#connect">MCP endpoint</a>
          <a className={link} href={`${docsUrl}/install`} target="_blank" rel="noopener noreferrer">Setup guide</a>
        </nav>
        <nav className={column} aria-label="Community">
          <h3 className={heading}>Community</h3>
          <a className={link} href={githubUrl}>GitHub</a>
          <a className={link} href={shareUrl} aria-label="Share on X">X</a>
          <LicenseDialog trigger={<button className={button}>MIT License</button>} />
        </nav>
      </div>
      <div
        data-testid="brand"
        className="mt-[.6em] h-[.765em] select-none overflow-hidden pr-[.08em] text-center text-[min(14vw,168px)] font-semibold leading-[.9] tracking-[-.06em] text-[#e9e9e5]"
        aria-hidden="true"
      >
        OpenNames
      </div>
    </footer>
  );
}
