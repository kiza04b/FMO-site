import type { Metadata } from 'next';
import { Container } from '@/components/layout/container';
import { ButtonLink } from '@/components/ui/button-link';
import { Card } from '@/components/ui/card';
import { ROUTES } from '@/config/routes';

export const metadata: Metadata = { title: 'Painel' };

export default function DashboardPage() {
  return (
    <Container className="py-10">
      <h1 className="text-2xl font-bold tracking-tight">Painel</h1>
      <Card className="mt-6">
        <p className="text-muted">
          Crie uma carreira privada ou um universo compartilhado e gerencie membros e clubes. Os
          demais sistemas do jogo serão adicionados em etapas futuras.
        </p>
        <ButtonLink href={ROUTES.universes} className="mt-4">
          Meus universos
        </ButtonLink>
      </Card>
    </Container>
  );
}
