'use client';

import { useRef } from 'react';
import { CopyButton } from '@/components/copy-button';
import { endpointLabel } from '@/lib/site';

export function EndpointField() {
  const code = useRef<HTMLElement>(null);
  return (
    <div className="flex min-h-15 w-[min(100%,520px)] items-center justify-between gap-3 rounded-xl border border-[#343431] bg-[#151514] py-2.25 pr-2.5 pl-5 text-left upto-690:gap-2 upto-690:py-2.5 upto-690:pr-2 upto-690:pl-3 upto-370:flex-wrap upto-370:justify-center upto-370:p-3">
      <code ref={code} className="text-[15px] text-[#dfdfd9] wrap-anywhere upto-690:text-[12px]">{endpointLabel}</code>
      <CopyButton target={code} variant="inverse" />
    </div>
  );
}
