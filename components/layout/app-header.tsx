import Link from 'next/link';
import type { ReactNode } from 'react';
import { ROUTES } from '@/config/routes';
import { siteConfig } from '@/config/site';
import { Container } from './container';

export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="border-b border-border bg-surface/60 backdrop-blur">
      <Container className="flex h-14 items-center justify-between">
        <Link href={ROUTES.home} className="font-semibold tracking-tight text-foreground">
          {siteConfig.name}
        </Link>
        {children}
      </Container>
    </header>
  );
}
