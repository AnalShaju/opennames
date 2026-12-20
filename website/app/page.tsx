import { CallToAction } from '@/components/call-to-action';
import { ClientList } from '@/components/client-list';
import { Hero } from '@/components/hero';
import { LicenseText } from '@/components/license-dialog';
import { SectionHeading } from '@/components/section-heading';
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
          <SectionHeading label="How it works" title="One question." accent="Every registry checked." />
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
