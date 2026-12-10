'use client';

import { Container } from '@/components/layout/container';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex flex-1 items-center">
      <Container className="py-16">
        <h1 className="text-3xl font-bold tracking-tight">Algo deu errado</h1>
        <p className="mt-2 text-muted">Ocorreu um erro inesperado. Tente novamente.</p>
        <Button className="mt-6" onClick={reset}>
          Tentar novamente
        </Button>
      </Container>
    </main>
  );
}
