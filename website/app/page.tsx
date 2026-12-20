import { CallToAction } from '@/components/call-to-action';
import { ClientList } from '@/components/client-list';
import { Hero } from '@/components/hero';
import { LicenseText } from '@/components/license-dialog';
import { SetupGuide } from '@/components/setup-dialog';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { ToolGrid } from '@/components/tool-grid';
import { Walkthrough } from '@/components/walkthrough';

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <ClientList />
        <section id="how" className="border-b border-line px-(--gutter) pt-24.75 pb-24 upto-800:py-16">
          <div className="text-center">
            <p className="status-dot justify-center">How it works</p>
            <h2 className="mt-4 text-[clamp(34px,8.5vw,56px)] font-medium leading-[1.05] tracking-[-.04em]">
              One question. <span className="block text-light">Every registry checked.</span>
            </h2>
          </div>
          <Walkthrough />
        </section>
        <ToolGrid />
        <CallToAction />
      </main>
      <SiteFooter />
      {/* Dialogs render only once opened. This keeps their text in the HTML for search engines. */}
      <div hidden>
        <h2>MCP setup</h2>
        <SetupGuide />
        <h2>MIT License</h2>
        <LicenseText />
      </div>
    </>
  );
}
