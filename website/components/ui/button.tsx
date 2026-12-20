import * as React from 'react';
import { cva, cx, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';

// shadcn/ui button, restyled for this site.
const buttonVariants = cva('control shrink-0 disabled:cursor-not-allowed disabled:opacity-70', {
  variants: {
    variant: {
      outline: 'border border-line-strong font-medium enabled:hover:bg-paper disabled:text-muted-foreground',
      solid: 'bg-ink font-semibold text-white transition-colors hover:bg-[#292927]',
      copy: 'border border-line-strong bg-white font-medium text-ink transition-colors hover:bg-paper',
      inverse: 'bg-paper font-medium text-ink hover:bg-[#deded9]',
      'outline-inverse': 'border border-[#3b3b37] font-medium hover:border-light',
      ghost: 'hover:bg-paper',
      plain: '',
    },
    size: {
      default: 'h-9 rounded-lg px-3 text-[13px]',
      sm: 'h-7 rounded-[7px] px-2.5 text-[12px]',
      nav: '-my-0.5 h-10 whitespace-nowrap rounded-lg px-4.5 upto-370:gap-1.5 upto-370:px-2.5 upto-370:text-[12px]',
      lg: 'h-12 rounded-[10px] px-5',
      icon: 'size-7 rounded-[7px]',
      copy: 'h-9 min-w-24 rounded-lg px-3 text-[13px] upto-690:gap-1.25 upto-690:px-2.25 upto-690:text-[12px]',
      'copy-large': 'h-10 rounded-lg px-4 text-[13px] upto-690:h-9 upto-690:gap-1.25 upto-690:px-3 upto-690:text-[12px]',
      none: '',
    },
  },
  defaultVariants: { variant: 'outline', size: 'default' },
});

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button';
  return <Comp data-slot="button" className={cx(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button };
