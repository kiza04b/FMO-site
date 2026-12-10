'use client';

import { ROUTES, universeUrl } from '@/config/routes';
import Link from 'next/link';
import { Container } from '@/components/layout/container';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { MODE_LABELS } from '@/shared/universes/types';
import { getUniversesErrorMessage } from '../api';
import { useLoad } from '../hooks/use-load';
import { listMyUniverses } from '../repository';

export function UniverseList() {
  const auth = useAuth();
  const uid = auth.user?.uid ?? '';
  const { state } = useLoad(() => listMyUniverses(uid), uid);

  return (
    <Container className="py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Meus universos</h1>
        <div className="flex gap-3">
          <ButtonLink href={ROUTES.universesJoin} variant="secondary">
            Entrar com convite
          </ButtonLink>
          <ButtonLink href={ROUTES.universesNew}>Criar universo</ButtonLink>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3">
        {state.status === 'loading' ? <Spinner label="Carregando universos" /> : null}
        {state.status === 'error' ? (
          <Alert variant="error">{getUniversesErrorMessage(state.error)}</Alert>
        ) : null}
        {state.status === 'ready' && state.data.length === 0 ? (
          <Card>
            <p className="text-muted">
              Você ainda não participa de nenhum universo. Crie uma carreira privada ou um universo
              compartilhado, ou entre em um com um convite.
            </p>
          </Card>
        ) : null}
        {state.status === 'ready'
          ? state.data.map((u) => (
              <Link
                key={u.id}
                href={universeUrl(u.id)}
                className="rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
              >
                <Card className="flex flex-wrap items-center justify-between gap-3 hover:bg-surface-hover">
                  <div>
                    <p className="font-semibold">{u.name}</p>
                    <p className="text-sm text-muted">
                      {MODE_LABELS[u.mode]} · {u.memberCount}{' '}
                      {u.memberCount === 1 ? 'membro' : 'membros'} · {u.clubCount} clubes
                    </p>
                  </div>
                  {u.status === 'archived' ? <Badge tone="warning">Arquivado</Badge> : null}
                </Card>
              </Link>
            ))
          : null}
      </div>
    </Container>
  );
}
