'use client';

import { useEffect, useRef, useState } from 'react';
import { MenuIcon, StarIcon } from '@/components/icons';
import { SetupDialog } from '@/components/setup-dialog';
import { Button } from '@/components/ui/button';
import { githubUrl } from '@/lib/site';

const link = 'control hover:text-ink';

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const closeOutside = (event: MouseEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !open) return;
      setOpen(false);
      menu.current?.focus();
    };
    document.addEventListener('click', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('click', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <header className="relative flex items-center gap-6 border-b border-line px-(--gutter) py-4 upto-690:gap-3.5 upto-690:py-3">
      <a data-testid="brand" className="control gap-2.5 text-[16px] font-semibold tracking-[-.02em] text-ink" href="#top">
        <img src="/mark.svg" width="22" height="22" alt="" />OpenNames
      </a>
      <Button
        ref={menu}
        variant="plain"
        size="none"
        className="hidden upto-690:order-1 upto-690:grid upto-690:size-9"
        aria-label="Menu"
        aria-controls="links"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <MenuIcon className="size-5" />
      </Button>
      <nav
        id="links"
        aria-label="Main"
        className={`ml-auto flex items-center gap-6 text-body upto-690:absolute upto-690:inset-x-0 upto-690:top-full upto-690:z-[2] upto-690:border-y upto-690:border-line upto-690:bg-paper upto-690:px-5 upto-690:py-[14px] upto-690:*:min-h-11 ${
          open ? 'upto-690:flex-col upto-690:items-start upto-690:gap-0' : 'upto-690:hidden'
        }`}
      >
        <a className={link} href="#how">How it works</a>
        <a className={link} href="#tools">Tools</a>
        <SetupDialog trigger={<button className={link}>Docs</button>} />
        <a className={link} href={githubUrl}><StarIcon className="size-3.5" />Star on GitHub</a>
      </nav>
      <Button asChild variant="solid" size="nav" className="upto-690:ml-auto">
        <a href="#connect">Connect</a>
      </Button>
    </header>
  );
}
