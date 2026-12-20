'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

export type SiteDialogProps = {
  /** The button or link that opens the dialog. */
  trigger: React.ReactElement;
  title: string;
  children: React.ReactNode;
};

export function SiteDialog({ trigger, title, children }: SiteDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* Opened here because link triggers must cancel navigation, which also cancels Radix's own toggle. */}
      <DialogTrigger asChild onClick={event => { event.preventDefault(); setOpen(true); }}>
        {trigger}
      </DialogTrigger>
      {/* Clicking the backdrop leaves the dialog open. */}
      <DialogContent aria-describedby={undefined} onInteractOutside={event => event.preventDefault()}>
        <div className="mb-5 flex items-center justify-between">
          <DialogTitle>{title}</DialogTitle>
          <DialogClose asChild>
            <Button>Close</Button>
          </DialogClose>
        </div>
        {children}
      </DialogContent>
    </Dialog>
  );
}
