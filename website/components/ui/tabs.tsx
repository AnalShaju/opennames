'use client';

import * as React from 'react';
import { cx } from 'class-variance-authority';
import { Tabs as TabsPrimitive } from 'radix-ui';

// shadcn/ui tabs, restyled for this site.
const Tabs = TabsPrimitive.Root;

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List data-slot="tabs-list" className={cx('flex gap-1', className)} {...props} />;
}

function TabsTrigger({ className, onMouseDown, ...props }: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cx(
        'control h-8.5 rounded-lg px-3.75 font-medium text-body not-aria-selected:hover:bg-paper aria-selected:bg-ink aria-selected:text-white',
        className,
      )}
      onMouseDown={event => {
        onMouseDown?.(event);
        // Radix focuses the tab from script, which would draw the keyboard focus ring on a mouse click.
        // Other buttons are left alone: focusing a tab also selects it.
        if (event.button === 0 && !event.ctrlKey) event.currentTarget.focus({ focusVisible: false } as FocusOptions);
      }}
      {...props}
    />
  );
}

/** The panel is left out of the tab order: its copy button is the next stop. */
function TabsContent(props: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content data-slot="tabs-content" tabIndex={-1} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
