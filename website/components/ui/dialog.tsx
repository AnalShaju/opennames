'use client';

import * as React from 'react';
import { cx } from 'class-variance-authority';
import { Dialog as DialogPrimitive } from 'radix-ui';

// shadcn/ui dialog, restyled for this site: no animation, centered without transforms.
const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

function DialogContent({ className, children, ...props }: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      {/* A plain backdrop: DialogPrimitive.Overlay would also stop the page from scrolling. */}
      <div data-slot="dialog-overlay" className="pointer-events-auto fixed inset-0 z-50 bg-[#0a0a0a55]" />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-modal="true"
        className={cx(
          'fixed inset-0 z-50 m-auto h-fit max-h-[calc(100%-34px)] w-fit max-w-[min(560px,92vw)] overflow-auto rounded-2xl border border-line-strong bg-white p-6.5 leading-[1.6]',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cx('text-[28px] font-medium leading-[1.05] tracking-[-.04em]', className)}
      {...props}
    />
  );
}

export { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger };
