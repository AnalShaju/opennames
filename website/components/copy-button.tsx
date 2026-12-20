'use client';

import { useEffect, useRef, useState } from 'react';
import { CopyIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { endpoint } from '@/lib/site';

const sizes = { outline: 'copy', inverse: 'copy-large' } as const;

type Props = {
  /** The element whose text is copied, and selected if the clipboard is unavailable. */
  target: React.RefObject<HTMLElement | null>;
  variant?: keyof typeof sizes;
  icon?: boolean;
  className?: string;
};

export function CopyButton({ target, variant = 'outline', icon, className = '' }: Props) {
  const [label, setLabel] = useState('Copy');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    const code = target.current;
    if (!code) return;
    const value = code.textContent ?? '';
    clearTimeout(timer.current);
    setLabel('Copy');
    let result = 'Copied';
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      result = 'Copy manually';
    }
    // The text may have changed while the write was pending.
    if (!code.isConnected || code.textContent !== value) return;
    if (result !== 'Copied') window.getSelection()?.selectAllChildren(code);
    setLabel(result);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLabel('Copy'), 1800);
  }

  return (
    <Button
      data-testid="copy"
      variant={variant}
      size={sizes[variant]}
      className={className}
      disabled={!endpoint}
      onClick={copy}
    >
      {icon && <CopyIcon className="size-3.25 upto-370:hidden" />}<span aria-live="polite">{label}</span>
    </Button>
  );
}
