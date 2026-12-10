'use client';

import { ROUTES } from '@/config/routes';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Container } from '@/components/layout/container';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/hooks/use-auth';
import { ID_PATTERNS } from '@/shared/limits';
import { MODE_LABELS, ROLE_LABELS } from '@/shared/universes/types';
import { getUniversesErrorMessage } from '../api';
import { useLoad } from '../hooks/use-load';
import { getMyMembership, getUniverse, listMembers, listUniverseClubs } from '../repository';
import { ClubsSection } from './clubs-section';
import { DangerZone } from './danger-zone';
import { InvitesSection } from './invites-section';
import { MembersSection } from './members-section';
import { SettingsSection } from './settings-section';

export function UniverseDetail() {
  const id = useSearchParams().get('id') ?? '';
  const auth = useAuth();
  const uid = auth.user?.uid ?? '';
  const validId = ID_PATTERNS.universeId.test(id);

  const load = useCallback(async () => {
    const [universe, me, members, clubs] = await Promise.all([
      getUniverse(id),
      getMyMembership(uid, id),
      listMembers(id),
      listUniverseClubs(id),
    ]);
    return { universe, me, members, clubs };
  }, [id, uid]);
  const { state, reload } = useLoad(validId ? load : () => Promise.resolve(null), `${id}:${uid}`);

  const notFound = (
    <Container className="py-10">
      <Alert variant="error">Universo não encontrado, ou você não participa dele.</Alert>
      <Link
        href={ROUTES.universes}
        className="mt-4 inline-block text-sm text-emerald-300 underline"
      >
        Voltar para meus universos
      </Link>
    </Container>
  );

  if (!validId) return notFound;
  if (state.status === 'loading') {
    return (
      <Container className="py-10">
        <Spinner label="Carregando universo" />
      </Container>
    );
  }
  if (state.status === 'error') {
    // Leitura negada pelas regras (não é membro / foi removido) aparece como erro de permissão.
    const denied = (state.error as { code?: string } | null)?.code === 'permission-denied';
    return denied ? (
      notFound
    ) : (
      <Container className="py-10">
        <Alert variant="error">{getUniversesErrorMessage(state.error)}</Alert>
      </Container>
    );
  }
  const data = state.data;
  if (!data || !data.universe || !data.me) return notFound;
  const { universe, me, members, clubs } = data;
  const role = me.role;

  return (
    <Container className="flex flex-col gap-6 py-10">
      <div>
        <Link href={ROUTES.universes} className="text-sm text-muted underline">
          ← Meus universos
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{universe.name}</h1>
          <Badge>{MODE_LABELS[universe.mode]}</Badge>
          <Badge tone="success">{ROLE_LABELS[role]}</Badge>
          {universe.status === 'archived' ? <Badge tone="warning">Arquivado</Badge> : null}
        </div>
        {universe.description ? <p className="mt-2 text-muted">{universe.description}</p> : null}
      </div>

      {universe.status === 'archived' ? (
        <Alert>Este universo está arquivado: somente leitura até o proprietário reativá-lo.</Alert>
      ) : null}

      <SettingsSection universe={universe} role={role} onChanged={reload} />
      <ClubsSection
        universe={universe}
        clubs={clubs}
        members={members}
        role={role}
        uid={uid}
        onChanged={reload}
      />
      <MembersSection
        universe={universe}
        members={members}
        role={role}
        uid={uid}
        onChanged={reload}
      />
      {universe.mode === 'shared' ? <InvitesSection universe={universe} role={role} /> : null}
      <Card>
        <DangerZone universe={universe} role={role} onChanged={reload} />
      </Card>
    </Container>
  );
}
