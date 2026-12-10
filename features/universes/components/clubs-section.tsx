'use client';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { can } from '@/shared/universes/permissions';
import type {
  MemberRole,
  MemberView,
  UniverseClubView,
  UniverseView,
} from '@/shared/universes/types';
import { useCommand } from '../hooks/use-command';

export function ClubsSection({
  universe,
  clubs,
  members,
  role,
  uid,
  onChanged,
}: {
  universe: UniverseView;
  clubs: UniverseClubView[];
  members: MemberView[];
  role: MemberRole;
  uid: string;
  onChanged: () => void;
}) {
  const { run, busy, error } = useCommand(onChanged);
  const active = universe.status === 'active';
  const me = members.find((m) => m.uid === uid);
  const nameOf = (u: string | null) => members.find((m) => m.uid === u)?.displayName ?? 'Treinador';
  const canAssign = active && can(role, 'club.assign');
  const canClaim =
    active && !me?.clubId && (role !== 'manager' || universe.settings.allowSelfClubClaim);

  return (
    <Card>
      <h2 className="mb-1 font-semibold">Clubes ({clubs.length})</h2>
      <p className="mb-4 text-xs text-muted">
        Dados de exemplo ou importados do catálogo do projeto.
      </p>
      {error ? (
        <Alert variant="error" className="mb-3">
          {error}
        </Alert>
      ) : null}
      <ul className="flex flex-col divide-y divide-border">
        {clubs.map((c) => {
          const free = !c.managerUid;
          const mine = c.managerUid === uid;
          return (
            <li key={c.clubId} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div>
                <span className="font-medium">{c.name}</span>{' '}
                {free ? (
                  <Badge>Livre</Badge>
                ) : (
                  <Badge tone="success">{mine ? 'Você' : nameOf(c.managerUid)}</Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {free && canClaim ? (
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => run('claimClub', { universeId: universe.id, clubId: c.clubId })}
                  >
                    Assumir
                  </Button>
                ) : null}
                {!free && active && (mine || can(role, 'club.release')) ? (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      run('releaseClub', { universeId: universe.id, targetUid: c.managerUid })
                    }
                  >
                    Liberar
                  </Button>
                ) : null}
                {free && canAssign && members.length > 0 ? (
                  <Select
                    label="Atribuir a"
                    value=""
                    disabled={busy}
                    onChange={(e) =>
                      e.target.value &&
                      run('assignClub', {
                        universeId: universe.id,
                        clubId: c.clubId,
                        targetUid: e.target.value,
                      })
                    }
                    options={[
                      { value: '', label: 'Escolha…' },
                      ...members.map((m) => ({ value: m.uid, label: m.displayName })),
                    ]}
                  />
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
