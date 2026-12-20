'use client';

import { useRef, useState } from 'react';
import { CopyButton } from '@/components/copy-button';
import { SetupDialog } from '@/components/setup-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { endpoint, endpointLabel, setupPrompt } from '@/lib/site';

const tabs = [
  {
    id: 'prompt',
    label: 'Setup Prompt',
    value: setupPrompt,
    hint: 'Copy and paste into your coding agent.',
    panel: 'items-start py-4 upto-690:flex-col upto-690:p-3',
    code: 'text-[13px] leading-[1.65]',
    copy: 'upto-690:self-end',
  },
  {
    id: 'url',
    label: 'MCP URL',
    value: endpointLabel,
    hint: 'Add this URL to your app as a Streamable HTTP server.',
    panel: 'items-center py-2.5 upto-690:pr-2 upto-690:pl-3',
    code: 'text-[15px]',
    copy: '',
  },
];

/** One tab's text and copy button. Switching tabs remounts it, which resets the button. */
function Endpoint({ tab }: { tab: (typeof tabs)[number] }) {
  const code = useRef<HTMLElement>(null);
  return (
    <TabsContent
      value={tab.id}
      className={`flex min-h-17 justify-between gap-3 pr-3 pl-5 text-left upto-690:gap-2 ${tab.panel}`}
    >
      <code ref={code} className={`wrap-anywhere upto-690:text-[12px] ${tab.code}`}>{tab.value}</code>
      <CopyButton target={code} icon className={tab.copy} />
    </TabsContent>
  );
}

export function ConnectBox() {
  const [selected, setSelected] = useState(tabs[0].id);
  const hint = tabs.find(tab => tab.id === selected)?.hint;

  return (
    <>
      <Tabs
        id="connect"
        value={selected}
        onValueChange={setSelected}
        className="mx-auto max-w-155 scroll-mt-[36vh] rounded-2xl border border-line-strong bg-white shadow-[0_12px_38px_#0000000d,0_1px_3px_#0000000a]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f0ec] py-2 pr-4.5 pl-2 upto-690:py-1.75 upto-690:pr-2.5 upto-690:pl-1.75 upto-690:text-[12px]">
          <TabsList aria-label="Connect OpenNames">
            {tabs.map(tab => (
              <TabsTrigger key={tab.id} value={tab.id} className="upto-690:px-2.5 upto-370:px-1.75">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <SetupDialog
            trigger={
              <a
                href="#docs"
                className="control text-[13px] text-muted-foreground hover:text-ink hover:underline upto-690:text-[12px] upto-370:text-[11px]"
              >
                Setup by app
              </a>
            }
          />
        </div>
        {tabs.map(tab => <Endpoint key={tab.id} tab={tab} />)}
      </Tabs>
      <p className="mt-3 text-[13px] leading-5 text-muted-foreground upto-690:text-[12px]">
        {endpoint ? hint : 'Public MCP URL pending · Preview only'}
      </p>
    </>
  );
}
