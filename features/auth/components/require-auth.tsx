'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { FullPageSpinner } from '@/components/ui/spinner';
import { ROUTES } from '@/config/routes';
import { useAuth } from '../hooks/use-auth';
import { FirebaseNotConfigured } from './firebase-not-configured';

/**
 * Protege áreas que exigem login. Visitantes são enviados para /login?next=<rota atual>.
 *
 * Importante: esta é uma proteção de EXPERIÊNCIA no navegador. A segurança dos dados vem das
 * Regras do Firestore (firestore.rules) e, no futuro, da validação de token nas Cloud Functions.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (auth.status === 'unauthenticated') {
      router.replace(`${ROUTES.login}?next=${encodeURIComponent(pathname)}`);
    }
  }, [auth.status, pathname, router]);

  if (auth.status === 'authenticated') return <>{children}</>;
  if (auth.status === 'unconfigured') return <FirebaseNotConfigured />;
  return <FullPageSpinner />;
}
