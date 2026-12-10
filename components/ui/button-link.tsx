import Link from 'next/link';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils/cn';

type ButtonLinkVariant = 'primary' | 'secondary';

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: ButtonLinkVariant };

const VARIANTS: Record<ButtonLinkVariant, string> = {
  primary: 'bg-emerald-500 text-emerald-950 hover:bg-emerald-400',
  secondary: 'border border-border bg-surface text-foreground hover:bg-surface-hover',
};

export function ButtonLink({ variant = 'primary', className, ...props }: ButtonLinkProps) {
  return (
    <Link
      className={cn(
        'inline-flex min-h-10 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  );
}
