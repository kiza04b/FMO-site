'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { FullPageSpinner } from '@/components/ui/spinner';
import { sanitizeRedirectPath } from '@/config/routes';
import { useAuth } from '../hooks/use-auth';
import { FirebaseNotConfigured } from './firebase-not-configured';

/**
 * Envolve telas de login/cadastro. Quem já está autenticado (inclusive logo após entrar)
 * é redirecionado para `?next=` (validado) ou para o painel. Esta é a única fonte de
 * navegação pós-login, então os formulários não precisam redirecionar por conta própria.
 *
 * Usa `useSearchParams`, portanto deve ficar dentro de um <Suspense>.
 */
export function GuestOnly({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const destination = sanitizeRedirectPath(searchParams.get('next'));

  useEffect(() => {
    if (auth.status === 'authenticated') {
      router.replace(destination);
    }
  }, [auth.status, destination, router]);

  if (auth.status === 'unauthenticated') return <>{children}</>;
  if (auth.status === 'unconfigured') return <FirebaseNotConfigured />;
  return <FullPageSpinner />;
}
