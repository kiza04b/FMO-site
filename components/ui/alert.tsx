import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils/cn';

type AlertVariant = 'error' | 'info';

type AlertProps = HTMLAttributes<HTMLDivElement> & { variant?: AlertVariant };

const VARIANTS: Record<AlertVariant, string> = {
  error: 'border-red-400/40 bg-red-400/10 text-red-300',
  info: 'border-sky-400/40 bg-sky-400/10 text-sky-200',
};

export function Alert({ variant = 'info', className, ...props }: AlertProps) {
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('rounded-lg border px-4 py-3 text-sm', VARIANTS[variant], className)}
      {...props}
    />
  );
}
