'use client';

import * as React from 'react';
import { cx } from 'class-variance-authority';
import { Tabs as TabsPrimitive } from 'radix-ui';

// shadcn/ui tabs, restyled for this site.
const Tabs = TabsPrimitive.Root;

function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List data-slot="tabs-list" className={cx('flex gap-1', className)} {...props} />;
}

// `solid` is the connect box; `pill` is the rounded switcher above the demo.
const triggerStyles = {
  solid: 'h-8.5 rounded-lg px-3.75 font-medium text-body not-aria-selected:hover:bg-paper aria-selected:bg-ink aria-selected:text-white',
  pill: 'h-10 min-w-0 whitespace-nowrap rounded-full px-4 text-[14px] font-medium leading-5 text-body hover:text-ink aria-selected:bg-white aria-selected:text-ink aria-selected:shadow-[0_1px_3px_#14141324] upto-370:px-2 upto-370:text-[13px]',
};

type TabsTriggerProps = React.ComponentProps<typeof TabsPrimitive.Trigger> & { variant?: keyof typeof triggerStyles };

function TabsTrigger({ className, variant = 'solid', onMouseDown, ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cx('control', triggerStyles[variant], className)}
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
