'use client';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { canRemoveMember, can } from '@/shared/universes/permissions';
import {
  ROLE_LABELS,
  type MemberRole,
  type MemberView,
  type UniverseView,
} from '@/shared/universes/types';
import { useCommand } from '../hooks/use-command';

export function MembersSection({
  universe,
  members,
  role,
  uid,
  onChanged,
}: {
  universe: UniverseView;
  members: MemberView[];
  role: MemberRole;
  uid: string;
  onChanged: () => void;
}) {
  const { run, busy, error } = useCommand(onChanged);
  const active = universe.status === 'active';
  const shared = universe.mode === 'shared';

  function confirmThen(text: string, fn: () => void) {
    if (window.confirm(text)) fn();
  }

  return (
    <Card>
      <h2 className="mb-4 font-semibold">
        Membros ({universe.memberCount}/{universe.settings.maxMembers})
      </h2>
      {error ? (
        <Alert variant="error" className="mb-3">
          {error}
        </Alert>
      ) : null}
      <ul className="flex flex-col divide-y divide-border">
        {members.map((m) => (
          <li key={m.uid} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <div>
              <span className="font-medium">{m.displayName}</span>{' '}
              <Badge>{ROLE_LABELS[m.role]}</Badge>{' '}
              {m.uid === uid ? <Badge tone="success">Você</Badge> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {active &&
              shared &&
              can(role, 'member.setRole') &&
              m.role !== 'owner' &&
              m.uid !== uid ? (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    run('setMemberRole', {
                      universeId: universe.id,
                      targetUid: m.uid,
                      role: m.role === 'admin' ? 'manager' : 'admin',
                    })
                  }
                >
                  {m.role === 'admin' ? 'Tornar treinador' : 'Tornar administrador'}
                </Button>
              ) : null}
              {active && shared && can(role, 'ownership.transfer') && m.uid !== uid ? (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    confirmThen(
                      `Transferir a propriedade para ${m.displayName}? Você passará a administrador.`,
                      () => run('transferOwnership', { universeId: universe.id, targetUid: m.uid }),
                    )
                  }
                >
                  Transferir propriedade
                </Button>
              ) : null}
              {active && m.uid !== uid && canRemoveMember(role, m.role) ? (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    confirmThen(`Remover ${m.displayName} do universo?`, () =>
                      run('removeMember', { universeId: universe.id, targetUid: m.uid }),
                    )
                  }
                >
                  Remover
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
