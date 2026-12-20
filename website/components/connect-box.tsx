'use client';

import { useRef, useState } from 'react';
import { CopyButton } from '@/components/copy-button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { endpoint, setupPrompt } from '@/lib/site';

const tabs = [
  {
    id: 'url',
    label: 'MCP URL',
    text: endpoint,
    hint: 'Connect your MCP-compatible AI agent using this URL.',
    panel: 'items-center py-2.5 upto-690:pr-2 upto-690:pl-3 upto-500:flex-col upto-500:items-start upto-500:p-3',
    // Sized to stay on one line down to 320px.
    code: 'text-[17px] font-medium upto-690:text-[13px] upto-500:text-[clamp(10px,3.2vw,14px)]',
    copy: 'upto-500:self-end',
  },
  {
    id: 'prompt',
    label: 'Setup Prompt',
    // The URL moves to the next line as a whole rather than breaking inside.
    text: <>{setupPrompt.slice(0, -endpoint.length)}<span className="whitespace-nowrap">{endpoint}</span></>,
    hint: 'Copy and paste into your coding agent.',
    // Laid out like a terminal line, after a prompt mark that is not copied.
    mark: '›',
    panel: 'items-center py-2.5 upto-690:flex-col upto-690:items-start upto-690:p-3 upto-370:p-2.5',
    code: 'text-[12px] leading-[1.65] upto-500:text-[clamp(10px,3vw,12px)]',
    copy: 'upto-690:self-end',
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
      <div className="flex min-w-0 items-baseline gap-2">
        {tab.mark && <span aria-hidden="true" className="select-none font-mono text-light">{tab.mark}</span>}
        <code ref={code} className={`wrap-anywhere ${tab.code}`}>{tab.text}</code>
      </div>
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
        <div className="border-b border-[#f0f0ec] p-2 upto-690:p-1.75 upto-690:text-[12px]">
          <TabsList aria-label="Connect OpenNames">
            {tabs.map(tab => (
              <TabsTrigger key={tab.id} value={tab.id} className="upto-690:px-2.5 upto-370:px-1.75">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {tabs.map(tab => <Endpoint key={tab.id} tab={tab} />)}
      </Tabs>
      <p className="mt-3 text-[13px] leading-5 text-muted-foreground upto-690:text-[12px]">
        {hint}
      </p>
    </>
  );
}
